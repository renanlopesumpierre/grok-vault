import type { Language } from "./types";

const PORTUGUESE = new Set([
  "não",
  "nao",
  "como",
  "para",
  "uma",
  "você",
  "voce",
  "sobre",
  "quais",
  "qual",
  "onde",
  "escrever",
  "escreve",
  "escreva",
  "descreva",
  "também",
  "tambem",
  "são",
  "sao",
  "está",
  "esta",
  "quando",
  "porque",
  "pelo",
  "pela",
  "isso",
  "este",
  "esse",
  "essa",
  "ficou",
  "sendo",
  "pedido",
  "quem",
  "sem",
  "mais",
  "muito",
  "aqui",
  "entre",
  "também",
  "num",
  "numa",
  "já",
  "ja",
  "dos",
  "das",
  "nosso",
  "nossa",
]);

const ENGLISH = new Set([
  "the",
  "what",
  "how",
  "does",
  "do",
  "we",
  "our",
  "where",
  "when",
  "why",
  "which",
  "who",
  "is",
  "are",
  "for",
  "with",
  "this",
  "that",
  "should",
  "can",
  "about",
  "from",
  "your",
  "into",
  "and",
  "not",
]);

export function detectLanguage(text: string): Language {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  let portuguese = 0;
  let english = 0;
  for (const word of words) {
    if (PORTUGUESE.has(word)) portuguese += 1;
    if (ENGLISH.has(word)) english += 1;
  }
  return portuguese > english ? "pt" : "en";
}

export function emptyMessage(language: Language): string {
  return language === "pt"
    ? "Nenhuma passagem deste vault corresponde a essa pergunta."
    : "No passage in this vault matches that question.";
}
