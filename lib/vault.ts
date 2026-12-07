import { parseNote } from "./parse";
import { filenameKey, normalizeKey } from "./text";
import type { Chunk, Note, RawFile, Vault, WikiLink } from "./types";

const CHUNK_SIZE = 900;

function splitLong(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (trimmed.length <= CHUNK_SIZE) return [trimmed];
  const parts: string[] = [];
  const paragraphs = trimmed.split(/\n{2,}/);
  let buffer = "";
  for (const paragraph of paragraphs) {
    if ((buffer + "\n\n" + paragraph).trim().length > CHUNK_SIZE && buffer) {
      parts.push(buffer.trim());
      buffer = paragraph;
    } else {
      buffer = buffer ? `${buffer}\n\n${paragraph}` : paragraph;
    }
  }
  if (buffer.trim()) parts.push(buffer.trim());
  return parts.length > 0 ? parts : [trimmed.slice(0, CHUNK_SIZE)];
}

export function chunksFor(note: Note): Chunk[] {
  const chunks: Chunk[] = [];
  let index = 0;
  for (const section of note.sections) {
    for (const part of splitLong(section.text)) {
      chunks.push({
        id: `${note.path}#${section.slug || "top"}:${index}`,
        path: note.path,
        title: note.title,
        heading: section.heading || note.title,
        slug: section.slug,
        text: part,
        tags: note.tags,
      });
      index += 1;
    }
  }
  return chunks;
}

export function buildVault(files: RawFile[]): Vault {
  const notes = files
    .filter((file) => file.path.toLowerCase().endsWith(".md"))
    .map((file) => parseNote(file.path, file.content))
    .sort((a, b) => a.title.localeCompare(b.title) || a.path.localeCompare(b.path));

  const byPath = new Map<string, Note>();
  const ranked = new Map<string, { note: Note; rank: number }>();
  const chunks: Chunk[] = [];

  const addKey = (key: string, note: Note, rank: number) => {
    const normalized = normalizeKey(key);
    if (!normalized) return;
    const previous = ranked.get(normalized);
    if (!previous || rank < previous.rank) ranked.set(normalized, { note, rank });
    const fileKey = filenameKey(key);
    if (fileKey && fileKey !== normalized) {
      const previousFile = ranked.get(fileKey);
      if (!previousFile || rank + 1 < previousFile.rank) {
        ranked.set(fileKey, { note, rank: rank + 1 });
      }
    }
  };

  for (const note of notes) {
    byPath.set(note.path, note);
    addKey(note.path, note, 0);
    addKey(note.title, note, 2);
    for (const alias of note.aliases) addKey(alias, note, 2);
    chunks.push(...chunksFor(note));
  }

  const byKey = new Map<string, Note>();
  for (const [key, entry] of ranked) byKey.set(key, entry.note);

  return { notes, chunks, byPath, byKey };
}

export function resolveNote(vault: Vault, target: string): Note | undefined {
  return vault.byKey.get(normalizeKey(target)) ?? vault.byKey.get(filenameKey(target));
}

export type Related = { note: Note; reason: "link" | "backlink" };

export function relatedNotes(vault: Vault, note: Note): Related[] {
  const found: Related[] = [];
  const seen = new Set<string>([note.path]);

  const add = (target: string, reason: Related["reason"]) => {
    const resolved = resolveNote(vault, target);
    if (!resolved || seen.has(resolved.path)) return;
    seen.add(resolved.path);
    found.push({ note: resolved, reason });
  };

  for (const link of note.links) add(link.target, "link");
  for (const other of vault.notes) {
    if (seen.has(other.path)) continue;
    const mentions = other.links.some((link: WikiLink) => resolveNote(vault, link.target)?.path === note.path);
    if (mentions) {
      seen.add(other.path);
      found.push({ note: other, reason: "backlink" });
    }
  }
  return found;
}
