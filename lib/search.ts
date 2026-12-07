import { tokenize } from "./text";
import type { Chunk, ScoredChunk, Vault } from "./types";

const K1 = 1.2;
const B = 0.75;
const RRF_K = 60;

type Doc = {
  chunk: Chunk;
  tf: Map<string, number>;
  len: number;
  weights: Map<string, number>;
  norm: number;
};

export type SearchIndex = {
  docs: Doc[];
  idf: Map<string, number>;
  bm25Idf: Map<string, number>;
  avgdl: number;
};

function counts(tokens: string[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const token of tokens) map.set(token, (map.get(token) ?? 0) + 1);
  return map;
}

function documentText(chunk: Chunk): string {
  const tags = chunk.tags.join(" ");
  return [chunk.title, chunk.title, chunk.heading, chunk.heading, tags, tags, chunk.text].join("\n");
}

export function buildIndex(vault: Vault): SearchIndex {
  const docs: Doc[] = vault.chunks.map((chunk) => {
    const tf = counts(tokenize(documentText(chunk)));
    let len = 0;
    for (const value of tf.values()) len += value;
    return { chunk, tf, len, weights: new Map(), norm: 0 };
  });

  const df = new Map<string, number>();
  for (const doc of docs) {
    for (const term of doc.tf.keys()) df.set(term, (df.get(term) ?? 0) + 1);
  }

  const n = docs.length;
  const idf = new Map<string, number>();
  const bm25Idf = new Map<string, number>();
  for (const [term, freq] of df) {
    idf.set(term, Math.log((n + 1) / (freq + 1)) + 1);
    bm25Idf.set(term, Math.log((n - freq + 0.5) / (freq + 0.5) + 1));
  }

  let total = 0;
  for (const doc of docs) {
    total += doc.len;
    let norm = 0;
    for (const [term, tf] of doc.tf) {
      const weight = (1 + Math.log(tf)) * (idf.get(term) ?? 0);
      doc.weights.set(term, weight);
      norm += weight * weight;
    }
    doc.norm = Math.sqrt(norm);
  }

  return { docs, idf, bm25Idf, avgdl: n === 0 ? 0 : total / n };
}

function bm25Scores(index: SearchIndex, query: Map<string, number>): Map<number, number> {
  const scores = new Map<number, number>();
  if (index.avgdl === 0) return scores;
  index.docs.forEach((doc, i) => {
    let score = 0;
    for (const term of query.keys()) {
      const tf = doc.tf.get(term);
      if (!tf) continue;
      const idf = index.bm25Idf.get(term) ?? 0;
      const denom = tf + K1 * (1 - B + B * (doc.len / index.avgdl));
      score += idf * ((tf * (K1 + 1)) / denom);
    }
    if (score > 0) scores.set(i, score);
  });
  return scores;
}

function cosineScores(index: SearchIndex, query: Map<string, number>): Map<number, number> {
  const weights = new Map<string, number>();
  let norm = 0;
  for (const [term, tf] of query) {
    const idf = index.idf.get(term);
    if (!idf) continue;
    const weight = (1 + Math.log(tf)) * idf;
    weights.set(term, weight);
    norm += weight * weight;
  }
  norm = Math.sqrt(norm);
  const scores = new Map<number, number>();
  if (norm === 0) return scores;
  index.docs.forEach((doc, i) => {
    if (doc.norm === 0) return;
    let dot = 0;
    for (const [term, weight] of weights) {
      const other = doc.weights.get(term);
      if (other) dot += weight * other;
    }
    const cosine = dot / (norm * doc.norm);
    if (cosine > 0) scores.set(i, cosine);
  });
  return scores;
}

function ranked(scores: Map<number, number>): number[] {
  return [...scores.entries()]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .map(([index]) => index);
}

export function search(index: SearchIndex, queryText: string, limit = 8): ScoredChunk[] {
  const query = counts(tokenize(queryText));
  if (query.size === 0 || index.docs.length === 0) return [];

  const keyword = bm25Scores(index, query);
  const vector = cosineScores(index, query);
  const fused = new Map<number, number>();

  ranked(keyword).forEach((docIndex, rank) => {
    fused.set(docIndex, (fused.get(docIndex) ?? 0) + 1 / (RRF_K + rank + 1));
  });
  ranked(vector).forEach((docIndex, rank) => {
    fused.set(docIndex, (fused.get(docIndex) ?? 0) + 1 / (RRF_K + rank + 1));
  });

  const terms = [...query.keys()];
  return [...fused.entries()]
    .map(([docIndex, score]) => {
      const chunk = index.docs[docIndex]?.chunk;
      if (!chunk) return null;
      const title = chunk.title.toLowerCase();
      const heading = chunk.heading.toLowerCase();
      let bonus = 0;
      for (const term of terms) {
        if (term.length < 3) continue;
        if (title.includes(term)) bonus += 0.02;
        if (heading.includes(term)) bonus += 0.012;
        if (chunk.tags.some((tag) => tag.includes(term))) bonus += 0.008;
      }
      return { chunk, score: score + bonus };
    })
    .filter((hit): hit is ScoredChunk => hit !== null && hit.score > 0)
    .sort((a, b) => b.score - a.score || a.chunk.path.localeCompare(b.chunk.path) || a.chunk.id.localeCompare(b.chunk.id))
    .slice(0, limit);
}

export function searchNotes(index: SearchIndex, queryText: string, limit = 20): ScoredChunk[] {
  const hits = search(index, queryText, Math.max(limit * 3, 12));
  const seen = new Set<string>();
  const notes: ScoredChunk[] = [];
  for (const hit of hits) {
    if (seen.has(hit.chunk.path)) continue;
    seen.add(hit.chunk.path);
    notes.push(hit);
    if (notes.length >= limit) break;
  }
  return notes;
}
