import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { inlineSegments } from "../lib/inline";
import { parseNote } from "../lib/parse";

describe("parseNote", () => {
  const note = parseNote(
    "Process/Critique checklist.md",
    `---
title: Critique checklist
tags: [process, critique]
aliases:
  - Critique
---
# Critique checklist

See [[How we work#Listen|the process]] and \`[[Not a link]]\`.

Use \`#111111\` in code.

#type

## Before

Print the work.
`,
  );

  it("reads frontmatter, headings, tags, and wikilinks", () => {
    assert.equal(note.title, "Critique checklist");
    assert.deepEqual(note.aliases, ["Critique"]);
    assert.ok(note.tags.includes("process"));
    assert.ok(note.tags.includes("critique"));
    assert.ok(note.tags.includes("type"));
    assert.equal(note.tags.includes("111111"), false);
    assert.equal(note.links.length, 1);
    assert.equal(note.links[0]?.target, "How we work");
    assert.equal(note.links[0]?.heading, "Listen");
    assert.equal(note.links[0]?.label, "the process");
    assert.ok(note.sections.some((section) => section.heading === "Before"));
  });
});

describe("inlineSegments", () => {
  it("splits wikilinks, code, bold, and citations", () => {
    const segments = inlineSegments("See [[Paper and grids#A4 posters|grids]] and **8 mm** `[1]` [1].", true);
    assert.equal(segments.some((segment) => segment.type === "wiki" && segment.label === "grids"), true);
    assert.equal(segments.some((segment) => segment.type === "bold" && segment.text === "8 mm"), true);
    assert.equal(segments.some((segment) => segment.type === "cite" && segment.n === 1), true);
    assert.equal(segments.some((segment) => segment.type === "wiki" && segment.target === "[1]"), false);
  });
});
