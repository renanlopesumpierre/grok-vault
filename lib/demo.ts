import { detectLanguage } from "./language";
import { readable, tokenize } from "./text";
import type { Citation, Excerpt, Language } from "./types";

const BANNER: Record<Language, string> = {
  en: "Demo mode: assembled from the notes, not written by Grok. Set XAI_API_KEY to use grok-4.7.",
  pt: "Modo demonstração: resposta montada a partir das notas, sem o Grok. Defina XAI_API_KEY para usar o grok-4.7.",
};

const SUMMARY_BANNER: Record<Language, string> = {
  en: "Demo mode: summary assembled from the note, not written by Grok. Set XAI_API_KEY to use grok-4.7.",
  pt: "Modo demonstração: resumo montado a partir da nota, sem o Grok. Defina XAI_API_KEY para usar o grok-4.7.",
};

function sentencesOf(text: string): string[] {
  return text
    .split(/\n+/)
    .flatMap((line) => readable(line).split(/(?<=[.!?])\s+/))
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length >= 24);
}

function scoreSentence(sentence: string, query: string[]): number {
  const tokens = new Set(tokenize(sentence));
  let score = 0;
  for (const term of query) {
    if (tokens.has(term)) score += term.length >= 5 ? 2 : 1;
  }
  return score;
}

export function citationsFrom(excerpts: Excerpt[]): Citation[] {
  return excerpts.map((excerpt, index) => ({
    n: index + 1,
    path: excerpt.path,
    title: excerpt.title,
    heading: excerpt.heading,
    slug: excerpt.slug,
    excerpt: readable(excerpt.text).slice(0, 240),
  }));
}

export function buildDemoAnswer(question: string, excerpts: Excerpt[]): { answer: string; language: Language } {
  const language = detectLanguage(question);
  const query = tokenize(question);
  const ranked: { text: string; n: number; score: number; order: number }[] = [];
  const perExcerpt = new Map<number, number>();

  excerpts.forEach((excerpt, index) => {
    for (const sentence of sentencesOf(excerpt.text)) {
      const score = scoreSentence(sentence, query);
      if (score <= 0) continue;
      ranked.push({ text: sentence, n: index + 1, score, order: index });
    }
  });

  ranked.sort((a, b) => b.score - a.score || a.order - b.order || a.text.localeCompare(b.text));
  const best = ranked[0]?.score ?? 0;
  const cutoff = best * 0.6;

  const picked: { text: string; n: number }[] = [];
  for (const candidate of ranked) {
    if (candidate.score < cutoff) continue;
    const used = perExcerpt.get(candidate.n) ?? 0;
    if (used >= 2) continue;
    perExcerpt.set(candidate.n, used + 1);
    picked.push({ text: candidate.text, n: candidate.n });
    if (picked.length >= 3) break;
  }

  if (picked.length === 0 && excerpts[0]) {
    const fallback = sentencesOf(excerpts[0].text)[0] ?? readable(excerpts[0].text).slice(0, 280);
    if (fallback) picked.push({ text: fallback, n: 1 });
  }

  const body = picked.map((sentence) => `${sentence.text} [${sentence.n}]`).join("\n\n");
  return { answer: `${BANNER[language]}\n\n${body}`.trim(), language };
}

export function buildDemoSummary(excerpt: Excerpt): { answer: string; language: Language } {
  const language = detectLanguage(`${excerpt.title}\n${excerpt.text}`);
  const lines = excerpt.text.split("\n");
  const points: string[] = [];
  let heading = excerpt.heading || excerpt.title;
  let pending: string[] = [];

  const flush = () => {
    const sentence = sentencesOf(pending.join("\n"))[0];
    if (sentence) points.push(`- ${heading}: ${sentence}`);
    else if (heading) points.push(`- ${heading}`);
    pending = [];
  };

  for (const line of lines) {
    const match = /^#{1,6}\s+(.+)$/.exec(line);
    if (match) {
      if (pending.length || points.length) flush();
      heading = (match[1] ?? "").trim();
      continue;
    }
    pending.push(line);
  }
  flush();

  const unique = points.filter((point, index) => points.indexOf(point) === index).slice(0, 6);
  const body = unique.length > 0 ? unique.join("\n") : readable(excerpt.text).slice(0, 400);
  return { answer: `${SUMMARY_BANNER[language]}\n\n${body}`.trim(), language };
}
