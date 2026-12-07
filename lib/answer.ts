import { DEFAULT_MODEL, type GrokEnv } from "./config";
import { buildDemoAnswer, buildDemoSummary, citationsFrom } from "./demo";
import { askMessages, callGrok, summaryMessages } from "./grok";
import { detectLanguage, emptyMessage } from "./language";
import type { AnswerResult, AskMode, Excerpt } from "./types";

export type AskBody = {
  question?: unknown;
  mode?: unknown;
  excerpts?: unknown;
};

export type AskOutcome =
  | { ok: true; result: AnswerResult }
  | { ok: false; status: number; error: string };

const MAX_QUESTION = 2000;
const MAX_EXCERPTS = 8;
const MAX_TEXT = 8000;

function asExcerpt(value: unknown): Excerpt | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  if (typeof record.path !== "string" || typeof record.title !== "string" || typeof record.text !== "string") {
    return null;
  }
  return {
    id: typeof record.id === "string" ? record.id : record.path,
    path: record.path.slice(0, 400),
    title: record.title.slice(0, 300),
    heading: typeof record.heading === "string" ? record.heading.slice(0, 300) : record.title.slice(0, 300),
    slug: typeof record.slug === "string" ? record.slug.slice(0, 300) : "",
    text: record.text.slice(0, MAX_TEXT),
  };
}

export function parseAskBody(body: AskBody): { ok: true; question: string; mode: AskMode; excerpts: Excerpt[] } | { ok: false; error: string } {
  if (typeof body.question !== "string" || !body.question.trim()) {
    return { ok: false, error: "Add a question." };
  }
  if (body.question.length > MAX_QUESTION) return { ok: false, error: "That question is too long." };
  const mode: AskMode = body.mode === "summarize" ? "summarize" : "ask";
  if (!Array.isArray(body.excerpts)) return { ok: false, error: "Missing excerpts." };
  const excerpts = body.excerpts.slice(0, MAX_EXCERPTS).map(asExcerpt);
  if (excerpts.some((excerpt) => excerpt === null)) return { ok: false, error: "An excerpt was malformed." };
  return { ok: true, question: body.question.trim(), mode, excerpts: excerpts as Excerpt[] };
}

export async function handleAsk(body: AskBody, env: GrokEnv, fetchImpl: typeof fetch = fetch): Promise<AskOutcome> {
  const parsed = parseAskBody(body);
  if (!parsed.ok) return { ok: false, status: 400, error: parsed.error };

  const { question, mode, excerpts } = parsed;
  const citations = citationsFrom(excerpts);

  if (mode === "ask" && excerpts.length === 0) {
    const language = detectLanguage(question);
    return {
      ok: true,
      result: { mode: "demo", model: null, answer: emptyMessage(language), citations: [], language },
    };
  }

  if (!env.apiKey) {
    if (mode === "summarize") {
      const excerpt = excerpts[0];
      if (!excerpt) return { ok: false, status: 400, error: "Missing the note to summarize." };
      const summary = buildDemoSummary(excerpt);
      return {
        ok: true,
        result: {
          mode: "demo",
          model: null,
          answer: summary.answer,
          citations: citations.slice(0, 1),
          language: summary.language,
        },
      };
    }
    const demo = buildDemoAnswer(question, excerpts);
    return {
      ok: true,
      result: { mode: "demo", model: null, answer: demo.answer, citations, language: demo.language },
    };
  }

  try {
    const messages =
      mode === "summarize"
        ? summaryMessages({
            title: excerpts[0]?.title ?? "Note",
            path: excerpts[0]?.path ?? "",
            text: excerpts[0]?.text ?? "",
          })
        : askMessages(
            question,
            excerpts.map((excerpt, index) => ({
              n: index + 1,
              title: excerpt.title,
              path: excerpt.path,
              heading: excerpt.heading,
              text: excerpt.text,
            })),
          );
    const answer = await callGrok(
      { apiKey: env.apiKey, model: env.model, effort: env.effort, messages },
      fetchImpl,
    );
    return {
      ok: true,
      result: {
        mode: "grok",
        model: env.model || DEFAULT_MODEL,
        answer,
        citations: mode === "summarize" ? citations.slice(0, 1) : citations,
        language: mode === "summarize" ? detectLanguage(excerpts[0]?.text ?? question) : detectLanguage(question),
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Grok request failed.";
    return { ok: false, status: 502, error: message };
  }
}
