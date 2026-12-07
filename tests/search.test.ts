import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { handleAsk } from "../lib/answer";
import { readVaultDir } from "../lib/disk";
import { buildIndex, search } from "../lib/search";
import { buildVault, relatedNotes, resolveNote } from "../lib/vault";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const files = readVaultDir(path.join(root, "sample-vault"));
const vault = buildVault(files);
const index = buildIndex(vault);

describe("sample vault", () => {
  it("is fictional sample data with every wikilink resolved", () => {
    assert.equal(files.length, 12);
    const joined = files.map((file) => file.content).join("\n");
    assert.match(joined, /fictional/i);
    assert.match(joined, /fictício/);
    assert.doesNotMatch(joined, /@/);
    for (const note of vault.notes) {
      for (const link of note.links) {
        assert.ok(resolveNote(vault, link.target), `${note.path} links to missing "${link.target}"`);
      }
    }
  });

  it("connects the reading room to the grid note", () => {
    const harbor = resolveNote(vault, "Harbor reading room");
    assert.ok(harbor);
    const related = relatedNotes(vault, harbor).map((item) => item.note.title);
    assert.ok(related.includes("Paper and grids"));
    assert.ok(related.includes("Quiet contrast"));
  });
});

describe("hybrid search", () => {
  it("ranks the critique checklist first", () => {
    const hits = search(index, "How does a critique run?", 5);
    assert.equal(hits[0]?.chunk.path, "Process/Critique checklist.md");
  });

  it("finds the A4 margin in the grid note", () => {
    const hits = search(index, "What margin do we use for A4 posters?", 5);
    assert.equal(hits[0]?.chunk.path, "Library/Paper and grids.md");
    assert.match(hits[0]?.chunk.text ?? "", /8 mm/);
  });

  it("finds the Portuguese briefing note", () => {
    const hits = search(index, "Como se escreve um briefing?", 5);
    assert.equal(hits[0]?.chunk.path, "Process/Como escrever um briefing.md");
  });

  it("finds the file naming note for versions", () => {
    const hits = search(index, "How are files versioned?", 5);
    assert.equal(hits[0]?.chunk.path, "Process/File naming.md");
  });

  it("answers from the sample vault in demo mode without calling the network", async () => {
    const question = "What margin do we use for A4 posters?";
    const hits = search(index, question, 6);
    let called = false;
    const outcome = await handleAsk(
      {
        question,
        mode: "ask",
        excerpts: hits.map((hit) => ({
          id: hit.chunk.id,
          path: hit.chunk.path,
          title: hit.chunk.title,
          heading: hit.chunk.heading,
          slug: hit.chunk.slug,
          text: hit.chunk.text,
        })),
      },
      {},
      () => {
        called = true;
        throw new Error("demo mode must not call Grok");
      },
    );
    assert.equal(called, false);
    assert.equal(outcome.ok, true);
    if (!outcome.ok) return;
    assert.equal(outcome.result.mode, "demo");
    assert.equal(outcome.result.language, "en");
    assert.match(outcome.result.answer, /8 mm/);
    assert.match(outcome.result.answer, /Demo mode/);
    assert.ok(outcome.result.citations.some((citation) => citation.path === "Library/Paper and grids.md"));
  });

  it("answers a Portuguese question from the Portuguese note", async () => {
    const question = "Como se escreve um briefing?";
    const hits = search(index, question, 6);
    const outcome = await handleAsk(
      {
        question,
        excerpts: hits.map((hit) => ({
          id: hit.chunk.id,
          path: hit.chunk.path,
          title: hit.chunk.title,
          heading: hit.chunk.heading,
          slug: hit.chunk.slug,
          text: hit.chunk.text,
        })),
      },
      {},
      () => {
        throw new Error("demo mode must not call Grok");
      },
    );
    assert.equal(outcome.ok, true);
    if (!outcome.ok) return;
    assert.equal(outcome.result.language, "pt");
    assert.match(outcome.result.answer, /Modo demonstração/);
    assert.match(outcome.result.answer, /uma página|quatro perguntas|briefing/i);
  });
});
