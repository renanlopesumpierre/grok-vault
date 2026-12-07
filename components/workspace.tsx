"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { MarkdownView } from "./markdown-view";
import { filesFromFileList, filesFromZip } from "../lib/import";
import { detectLanguage, emptyMessage } from "../lib/language";
import { slugify } from "../lib/text";
import { buildIndex, search, searchNotes } from "../lib/search";
import type { AnswerResult, Excerpt, RawFile } from "../lib/types";
import { buildVault, relatedNotes, resolveNote } from "../lib/vault";

function noteBody(note: { title: string; body: string }): string {
  const lines = note.body.split("\n");
  const index = lines.findIndex((line) => line.trim() === `# ${note.title}`);
  if (index >= 0 && index < 8) {
    lines.splice(index, 1);
    return lines.join("\n").trim();
  }
  return note.body.trim();
}

const PROMPTS = [
  "What margin do we use for A4 posters?",
  "How does a critique run?",
  "Como se escreve um briefing?",
];

type Health = {
  demo: boolean;
  model: string;
};

export function Workspace() {
  const [health, setHealth] = useState<Health>({ demo: true, model: "grok-4.7" });
  const [files, setFiles] = useState<RawFile[]>([]);
  const [vaultName, setVaultName] = useState("Atelier North");
  const [sample, setSample] = useState(true);
  const [ready, setReady] = useState(false);
  const [filter, setFilter] = useState("");
  const [draft, setDraft] = useState("");
  const [activePath, setActivePath] = useState<string | null>(null);
  const [activeSlug, setActiveSlug] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnswerResult | null>(null);
  const folderRef = useRef<HTMLInputElement>(null);
  const zipRef = useRef<HTMLInputElement>(null);
  const sampleRef = useRef<RawFile[] | null>(null);

  const vault = useMemo(() => buildVault(files), [files]);
  const index = useMemo(() => buildIndex(vault), [vault]);
  const active = activePath ? vault.byPath.get(activePath) : undefined;
  const related = active ? relatedNotes(vault, active) : [];
  const listed = useMemo(() => {
    if (!filter.trim()) return vault.notes.map((note) => ({ note, snippet: "" }));
    return searchNotes(index, filter, 30).flatMap((hit) => {
      const note = vault.byPath.get(hit.chunk.path);
      if (!note) return [];
      return [{ note, snippet: hit.chunk.text.replace(/\s+/g, " ").slice(0, 140) }];
    });
  }, [filter, index, vault]);

  async function loadSample() {
    const response = await fetch("/api/sample");
    if (!response.ok) throw new Error("Could not load the sample vault.");
    const data = (await response.json()) as { name: string; notes: RawFile[] };
    sampleRef.current = data.notes;
    openVault(data.notes, data.name || "Atelier North", true);
  }

  function openVault(next: RawFile[], name: string, isSample: boolean) {
    setFiles(next);
    setVaultName(name);
    setSample(isSample);
    setFilter("");
    setResult(null);
    setError(null);
    setActiveSlug("");
    const welcome = next.find((file) => file.path.endsWith("Welcome.md"));
    setActivePath(welcome?.path ?? next[0]?.path ?? null);
  }

  useEffect(() => {
    let cancel = false;
    (async () => {
      try {
        const [healthResponse, sampleResponse] = await Promise.all([fetch("/api/health"), fetch("/api/sample")]);
        if (cancel) return;
        if (healthResponse.ok) {
          const body = (await healthResponse.json()) as Health;
          setHealth({ demo: body.demo, model: body.model || "grok-4.7" });
        }
        if (!sampleResponse.ok) throw new Error("Could not load the sample vault.");
        const data = (await sampleResponse.json()) as { name: string; notes: RawFile[] };
        sampleRef.current = data.notes;
        openVault(data.notes, data.name || "Atelier North", true);
      } catch (cause) {
        if (!cancel) setError(cause instanceof Error ? cause.message : "Could not start.");
      } finally {
        if (!cancel) setReady(true);
      }
    })();
    return () => {
      cancel = true;
    };
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      document.querySelector(".note-btn.active")?.scrollIntoView({ block: "center" });
      if (activeSlug) document.getElementById(`h-${activeSlug}`)?.scrollIntoView({ block: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, [activeSlug, activePath, filter]);

  function openNote(path: string, slug = "") {
    setActivePath(path);
    setActiveSlug(slug);
  }

  function openTarget(target: string, heading?: string) {
    const note = resolveNote(vault, target);
    if (!note) return;
    openNote(note.path, heading ? slugify(heading) : "");
  }

  async function onFolder(event: React.ChangeEvent<HTMLInputElement>) {
    const list = event.target.files;
    if (!list || list.length === 0) return;
    try {
      const next = await filesFromFileList(list);
      const root = list[0]?.webkitRelativePath?.split("/")[0];
      openVault(next, root || "Uploaded folder", false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not read that folder.");
    } finally {
      event.target.value = "";
    }
  }

  async function onZipFile(file: File) {
    try {
      const next = filesFromZip(new Uint8Array(await file.arrayBuffer()));
      openVault(next, file.name.replace(/\.zip$/i, ""), false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not read that zip.");
    }
  }

  async function ask(question: string, mode: "ask" | "summarize" = "ask", preset?: Excerpt[]) {
    const trimmed = question.trim();
    if (!trimmed || pending) return;
    setDraft(trimmed);
    setError(null);
    setPending(true);
    try {
      let excerpts = preset;
      if (!excerpts) {
        const hits = search(index, trimmed, 6);
        excerpts = hits.map((hit) => ({
          id: hit.chunk.id,
          path: hit.chunk.path,
          title: hit.chunk.title,
          heading: hit.chunk.heading,
          slug: hit.chunk.slug,
          text: hit.chunk.text.slice(0, 1800),
        }));
      }
      if (mode === "ask" && excerpts.length === 0) {
        const language = detectLanguage(trimmed);
        setResult({ mode: "demo", model: null, answer: emptyMessage(language), citations: [], language });
        return;
      }
      const response = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmed, mode, excerpts }),
      });
      const body = (await response.json()) as AnswerResult & { error?: string };
      if (!response.ok) throw new Error(body.error || "The request failed.");
      setResult(body);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The request failed.");
    } finally {
      setPending(false);
    }
  }

  function summarize() {
    if (!active) return;
    const text = active.body.slice(0, 8000);
    void ask(`Summarize ${active.title}`, "summarize", [
      {
        id: active.path,
        path: active.path,
        title: active.title,
        heading: active.title,
        slug: "",
        text,
      },
    ]);
  }

  function openCitation(n: number) {
    const citation = result?.citations.find((item) => item.n === n);
    if (!citation) return;
    openNote(citation.path, citation.slug);
  }

  const banner = [
    sample
      ? "Sample data. Atelier North is a fictional studio. No person, client, or figure here is real."
      : "Your notes stay in this browser.",
    health.demo ? "Demo mode does not call Grok." : `Grok (${health.model}) only receives the passages retrieved for a question.`,
  ].join(" ");

  return (
    <>
      <header className="topbar">
        <div className="brand">
          <div className="wordmark">GROK VAULT</div>
          <div className="tagline">Ask an Obsidian vault with Grok</div>
        </div>
        <div className="badge">{health.demo ? "Demo mode" : health.model}</div>
      </header>
      <p className="banner">{banner}</p>
      <div
        className="shell"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          const file = event.dataTransfer.files?.[0];
          if (file && file.name.toLowerCase().endsWith(".zip")) void onZipFile(file);
        }}
      >
        <section className="col" aria-label="Notes">
          <div className="col-h">
            <h2 className="kicker">Notes</h2>
            <span className="meta">
              {ready ? `${vault.notes.length} notes · ${vault.chunks.length} passages` : "Indexing…"}
            </span>
          </div>
          <div className="pad">
            <label className="sr-only" htmlFor="filter">
              Search notes
            </label>
            <input
              id="filter"
              className="search"
              value={filter}
              placeholder={`Search ${vaultName}`}
              onChange={(event) => setFilter(event.target.value)}
            />
          </div>
          <div className="tools">
            <button type="button" className="ghost" onClick={() => folderRef.current?.click()}>
              Open folder
            </button>
            <button type="button" className="ghost" onClick={() => zipRef.current?.click()}>
              Open zip
            </button>
            {!sample && (
              <button
                type="button"
                className="ghost"
                onClick={() => sampleRef.current && openVault(sampleRef.current, "Atelier North", true)}
              >
                Sample
              </button>
            )}
          </div>
          <input
            ref={folderRef}
            className="sr-only"
            type="file"
            multiple
            onChange={(event) => void onFolder(event)}
            webkitdirectory=""
          />
          <input
            ref={zipRef}
            className="sr-only"
            type="file"
            accept=".zip,application/zip"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void onZipFile(file);
              event.target.value = "";
            }}
          />
          <div className="scroll">
            {listed.map(({ note, snippet }) => (
              <button
                key={note.path}
                type="button"
                className={note.path === activePath ? "note-btn active" : "note-btn"}
                onClick={() => openNote(note.path)}
              >
                <strong>{note.title}</strong>
                <span className="path">{note.path}</span>
                {snippet ? <span className="snippet">{snippet}</span> : null}
                {note.tags.length > 0 && (
                  <span className="tags">
                    {note.tags.slice(0, 3).map((tag) => (
                      <span key={tag} className="tag">
                        #{tag}
                      </span>
                    ))}
                  </span>
                )}
              </button>
            ))}
            {ready && listed.length === 0 && <p className="empty">No notes match that search.</p>}
          </div>
        </section>

        <section className="col" aria-label="Ask Grok">
          <div className="col-h">
            <h2 className="kicker">Ask Grok</h2>
            <span className="meta">{health.demo ? "Answers stay local" : "Grounded in the notes"}</span>
          </div>
          <form
            className="pad"
            onSubmit={(event) => {
              event.preventDefault();
              void ask(draft);
            }}
          >
            <label className="sr-only" htmlFor="question">
              Question
            </label>
            <textarea
              id="question"
              className="ask-input"
              value={draft}
              placeholder="Ask in English or Portuguese"
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void ask(draft);
                }
              }}
            />
            <div className="row form-row">
              <button className="primary" type="submit" disabled={pending || !draft.trim() || !ready}>
                {pending ? "Asking…" : "Ask"}
              </button>
              <span className="meta">Keyword search plus TF-IDF, on this machine</span>
            </div>
          </form>
          <div className="prompts">
            {PROMPTS.map((prompt) => (
              <button key={prompt} type="button" className="chip" onClick={() => void ask(prompt)} disabled={!ready || pending}>
                {prompt}
              </button>
            ))}
          </div>
          <div className="scroll" aria-live="polite">
            {error && <p className="error">{error}</p>}
            {pending && <p className="empty">Searching the vault…</p>}
            {result && (
              <>
                <p className="kicker answer-kicker">{result.mode === "grok" ? result.model : "Demo mode"}</p>
                <MarkdownView text={result.answer} cites onCite={openCitation} />
                {result.citations.length > 0 && (
                  <>
                    <p className="kicker answer-kicker">Sources</p>
                    {result.citations.map((citation) => (
                      <button
                        key={`${citation.n}-${citation.path}-${citation.slug}`}
                        type="button"
                        className={
                          citation.path === activePath && citation.slug === activeSlug ? "source active" : "source"
                        }
                        onClick={() => openCitation(citation.n)}
                      >
                        <span className="num">{citation.n}</span>
                        <span>
                          <strong>{citation.title}</strong>
                          {citation.heading && citation.heading !== citation.title ? ` · ${citation.heading}` : ""}
                          <small>{citation.path}</small>
                        </span>
                      </button>
                    ))}
                  </>
                )}
              </>
            )}
            {!result && !pending && (
              <p className="empty">
                A citation opens the note at the heading it came from. In demo mode the wording is taken from the notes. With an API key, Grok writes it.
              </p>
            )}
          </div>
        </section>

        <section className="col" aria-label="Note">
          {active ? (
            <>
              <div className="reader-h">
                <p className="kicker">Note</p>
                <h2>{active.title}</h2>
                <p className="meta">{active.path}</p>
              </div>
              <div className="reader-actions">
                <button type="button" className="ghost" onClick={summarize} disabled={pending}>
                  Summarize this note
                </button>
              </div>
              {related.length > 0 && (
                <div className="related">
                  {related.map((item) => (
                    <button key={item.note.path} type="button" className="rel" onClick={() => openNote(item.note.path)}>
                      {item.note.title}
                    </button>
                  ))}
                </div>
              )}
              <div className="scroll">
                <MarkdownView text={noteBody(active)} activeSlug={activeSlug} onWiki={openTarget} />
              </div>
            </>
          ) : (
            <p className="empty">{ready ? "Open a note, or ask a question and follow a citation." : "Indexing the sample vault…"}</p>
          )}
        </section>
      </div>
    </>
  );
}
