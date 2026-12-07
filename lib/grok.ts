import { CHAT_COMPLETIONS_URL, DEFAULT_MODEL, DEFAULT_REASONING_EFFORT } from "./config";

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

const ASK_SYSTEM = `You are Grok. You answer questions about one Obsidian vault.
Rules:
- Use only the numbered excerpts. Do not add facts from outside them.
- If the excerpts do not contain the answer, say that you cannot find it in the vault.
- Write in the same language as the question. English and Portuguese are both expected.
- Cite excerpts with bracket numbers like [1], using the numbers you were given.
- Be concise and specific. Keep figures, steps, and note names that appear in the excerpts.
- Do not invent people, clients, metrics, or sources.`;

const SUMMARY_SYSTEM = `You are Grok. Summarize the single Obsidian note you are given.
Rules:
- Use only the note.
- Write in the same language as the note.
- One short paragraph, then up to four bullets if the note has clear parts.
- Do not invent facts, people, or numbers.`;

export function askMessages(question: string, excerpts: { n: number; title: string; path: string; heading: string; text: string }[]): ChatMessage[] {
  const blocks = excerpts
    .map(
      (excerpt) =>
        `[${excerpt.n}] ${excerpt.title} (${excerpt.path}) — ${excerpt.heading}\n${excerpt.text}`,
    )
    .join("\n\n");
  return [
    { role: "system", content: ASK_SYSTEM },
    { role: "user", content: `Question: ${question}\n\nExcerpts:\n${blocks}` },
  ];
}

export function summaryMessages(excerpt: { title: string; path: string; text: string }): ChatMessage[] {
  return [
    { role: "system", content: SUMMARY_SYSTEM },
    {
      role: "user",
      content: `Title: ${excerpt.title}\nPath: ${excerpt.path}\n\n${excerpt.text}`,
    },
  ];
}

function sanitize(text: string, apiKey: string): string {
  const cleaned = apiKey ? text.split(apiKey).join("[redacted]") : text;
  return cleaned.replace(/\s+/g, " ").trim().slice(0, 500);
}

function textFromContent(content: unknown): string {
  if (typeof content === "string") return content.trim();
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object" && "text" in part && typeof part.text === "string") return part.text;
        return "";
      })
      .join("")
      .trim();
  }
  return "";
}

export async function callGrok(
  options: {
    apiKey: string;
    model?: string;
    effort?: string;
    messages: ChatMessage[];
  },
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const model = options.model || DEFAULT_MODEL;
  const effort = options.effort || DEFAULT_REASONING_EFFORT;
  let response: Response;
  try {
    response = await fetchImpl(CHAT_COMPLETIONS_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${options.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: options.messages,
        reasoning_effort: effort,
      }),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "network error";
    throw new Error(`Grok request failed: ${sanitize(message, options.apiKey)}`);
  }

  const raw = await response.text();
  if (!response.ok) {
    throw new Error(`Grok request failed (${response.status}). ${sanitize(raw, options.apiKey)}`.trim());
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("Grok returned a response that was not JSON.");
  }

  const content =
    parsed &&
    typeof parsed === "object" &&
    "choices" in parsed &&
    Array.isArray(parsed.choices)
      ? textFromContent(
          (parsed.choices[0] as { message?: { content?: unknown } } | undefined)?.message?.content,
        )
      : "";

  if (!content) throw new Error("Grok returned no answer text.");
  return content;
}
