import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { runCli } from "../cli/index";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

describe("cli", () => {
  it("answers from the sample vault without calling Grok", async () => {
    const lines: string[] = [];
    const code = await runCli(["ask", "What margin do we use for A4 posters?"], {
      cwd: root,
      env: {},
      log: (line) => lines.push(line),
      fetchImpl: () => {
        throw new Error("demo mode must not call Grok");
      },
    });
    const output = lines.join("\n");
    assert.equal(code, 0);
    assert.match(output, /Demo mode/);
    assert.match(output, /8 mm/);
    assert.match(output, /Paper and grids/);
  });

  it("summarizes a note by title", async () => {
    const lines: string[] = [];
    const code = await runCli(["summarize", "Harbor reading room"], {
      cwd: root,
      env: {},
      log: (line) => lines.push(line),
      fetchImpl: () => {
        throw new Error("demo mode must not call Grok");
      },
    });
    assert.equal(code, 0);
    assert.match(lines.join("\n"), /reading room|poster|8 mm/i);
  });
});
