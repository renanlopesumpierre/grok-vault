const STOP = new Set([
  "a",
  "an",
  "the",
  "and",
  "or",
  "of",
  "to",
  "in",
  "on",
  "for",
  "with",
  "from",
  "by",
  "at",
  "as",
  "is",
  "are",
  "was",
  "were",
  "be",
  "it",
  "its",
  "this",
  "that",
  "these",
  "those",
  "we",
  "our",
  "you",
  "your",
  "they",
  "their",
  "how",
  "what",
  "when",
  "where",
  "why",
  "which",
  "who",
  "does",
  "did",
  "do",
  "can",
  "should",
  "would",
  "could",
  "please",
  "tell",
  "me",
  "about",
  "into",
  "there",
  "use",
  "using",
  "used",
  "o",
  "os",
  "as",
  "um",
  "uma",
  "de",
  "da",
  "do",
  "das",
  "dos",
  "e",
  "em",
  "no",
  "na",
  "nos",
  "nas",
  "para",
  "por",
  "com",
  "que",
  "se",
  "ao",
  "aos",
  "como",
  "qual",
  "quais",
]);

export function tokenize(text: string): string[] {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const out: string[] = [];
  for (const word of words) {
    if (STOP.has(word)) continue;
    if (word.length < 2 && !/\d/.test(word)) continue;
    out.push(word);
    if (word.length >= 6) out.push(word.slice(0, 5));
  }
  return out;
}

export function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
}

export function normalizeKey(value: string): string {
  return value
    .replace(/\\/g, "/")
    .replace(/\.md$/i, "")
    .toLowerCase()
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function filenameKey(value: string): string {
  const normalized = normalizeKey(value);
  const parts = normalized.split("/");
  return parts[parts.length - 1] ?? normalized;
}

export function readable(text: string): string {
  return text
    .replace(/\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|([^\]]+))?\]\]/g, (_, target: string, label?: string) =>
      (label || target).trim(),
    )
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/^>\s?/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}
