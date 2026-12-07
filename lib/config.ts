/**
 * Model id checked against https://docs.x.ai/docs/models on 2026-12-07.
 * Grok 4.7 is the flagship chat model. Override with XAI_MODEL if that changes.
 */
export const DEFAULT_MODEL = "grok-4.7";

/** Latency-sensitive grounded answers. grok-4.7's own default is "high". */
export const DEFAULT_REASONING_EFFORT = "low";

export const XAI_BASE_URL = "https://api.x.ai/v1";
export const CHAT_COMPLETIONS_URL = `${XAI_BASE_URL}/chat/completions`;

export type GrokEnv = {
  apiKey?: string;
  model?: string;
  effort?: string;
};

export function readGrokEnv(source: NodeJS.ProcessEnv = process.env): GrokEnv {
  const apiKey = source.XAI_API_KEY?.trim() || undefined;
  const model = source.XAI_MODEL?.trim() || undefined;
  const effort = source.XAI_REASONING_EFFORT?.trim() || undefined;
  return { apiKey, model, effort };
}

export function healthStatus(env: GrokEnv) {
  return {
    demo: !env.apiKey,
    model: env.model || DEFAULT_MODEL,
    reasoningEffort: env.effort || DEFAULT_REASONING_EFFORT,
    endpoint: CHAT_COMPLETIONS_URL,
  };
}
