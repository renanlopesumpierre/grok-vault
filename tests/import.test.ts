import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { strToU8, zipSync } from "fflate";
import { filesFromZip, safeMarkdownPath, stripCommonRoot } from "../lib/import";

describe("import", () => {
  it("rejects paths that leave the vault", () => {
    assert.equal(safeMarkdownPath("../secret.md"), null);
    assert.equal(safeMarkdownPath(".obsidian/config.md"), null);
    assert.equal(safeMarkdownPath("Notes/Hello.md"), "Notes/Hello.md");
  });

  it("reads markdown out of a zip and drops the wrapper folder", () => {
    const zipped = zipSync({
      "Atelier/Welcome.md": strToU8("---\ntitle: Welcome\n---\n# Welcome\n\nHello."),
      "Atelier/Studio/About.md": strToU8("# About\n\nA note."),
      "Atelier/.obsidian/core.md": strToU8("skip"),
      "__MACOSX/Atelier/Welcome.md": strToU8("skip"),
      "../outside.md": strToU8("skip"),
    });
    const files = filesFromZip(zipped);
    assert.deepEqual(
      files.map((file) => file.path),
      ["Studio/About.md", "Welcome.md"],
    );
  });

  it("strips a shared root folder", () => {
    const stripped = stripCommonRoot([
      { path: "Vault/A.md", content: "a" },
      { path: "Vault/Sub/B.md", content: "b" },
    ]);
    assert.deepEqual(
      stripped.map((file) => file.path),
      ["A.md", "Sub/B.md"],
    );
  });
});
