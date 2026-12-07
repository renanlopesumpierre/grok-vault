import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { handleAsk } from "../lib/answer";
import { healthStatus } from "../lib/config";
import { CHAT_COMPLETIONS_URL, DEFAULT_MODEL } from "../lib/config";

describe("Grok request", () => {
  it("does not put the API key in the body and targets the chat completions endpoint", async () => {
    const secret = "test-key-should-not-leak";
    let url = "";
    let body = "";
    let authorization = "";
    const outcome = await handleAsk(
      {
        question: "What is the margin?",
        mode: "ask",
        excerpts: [
          {
            id: "1",
            path: "Library/Paper and grids.md",
            title: "Paper and grids",
            heading: "A4 posters",
            slug: "a4-posters",
            text: "A4 posters use an 8 mm margin on every edge.",
          },
        ],
      },
      { apiKey: secret },
      async (input, init) => {
        url = String(input);
        body = String(init?.body ?? "");
        authorization = new Headers(init?.headers).get("authorization") ?? "";
        return new Response(
          JSON.stringify({ choices: [{ message: { content: "The margin is 8 mm. [1]" } }] }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      },
    );

    assert.equal(url, CHAT_COMPLETIONS_URL);
    assert.equal(authorization, `Bearer ${secret}`);
    const parsed = JSON.parse(body) as { model: string; reasoning_effort: string; messages: { role: string }[] };
    assert.equal(parsed.model, DEFAULT_MODEL);
    assert.equal(parsed.reasoning_effort, "low");
    assert.equal(parsed.messages[0]?.role, "system");
    assert.equal(body.includes(secret), false);
    assert.equal(outcome.ok, true);
    if (!outcome.ok) return;
    assert.equal(outcome.result.mode, "grok");
    assert.equal(outcome.result.model, DEFAULT_MODEL);
    assert.match(outcome.result.answer, /8 mm/);
  });

  it("redacts the key from an error body", async () => {
    const secret = "super-secret-key";
    const outcome = await handleAsk(
      {
        question: "What is the margin?",
        excerpts: [
          {
            path: "Note.md",
            title: "Note",
            heading: "Note",
            text: "A long enough excerpt for the request validator to accept this note.",
          },
        ],
      },
      { apiKey: secret },
      async () => new Response(`invalid ${secret}`, { status: 401 }),
    );
    assert.equal(outcome.ok, false);
    if (outcome.ok) return;
    assert.equal(outcome.status, 502);
    assert.equal(outcome.error.includes(secret), false);
    assert.match(outcome.error, /401/);
  });

  it("reports demo mode without revealing a key", () => {
    const status = healthStatus({ apiKey: "secret-value", model: "grok-4.7" });
    assert.equal(status.demo, false);
    assert.equal(JSON.stringify(status).includes("secret-value"), false);
    assert.equal(healthStatus({}).demo, true);
    assert.equal(healthStatus({}).model, DEFAULT_MODEL);
  });
});
