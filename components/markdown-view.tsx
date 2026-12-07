"use client";

import { inlineSegments, type Segment } from "../lib/inline";
import { slugify } from "../lib/text";

type Block =
  | { type: "h"; level: number; text: string; slug: string }
  | { type: "p"; text: string }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[] }
  | { type: "quote"; text: string }
  | { type: "code"; text: string };

function blockify(text: string): Block[] {
  const lines = text.replace(/^\uFEFF/, "").split("\n");
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? "";
    if (!line.trim()) {
      i += 1;
      continue;
    }
    const heading = /^(#{1,6})\s+(.+)$/.exec(line);
    if (heading) {
      const title = (heading[2] ?? "").trim();
      blocks.push({ type: "h", level: heading[1]?.length ?? 1, text: title, slug: slugify(title) });
      i += 1;
      continue;
    }
    if (line.startsWith("```")) {
      const buf: string[] = [];
      i += 1;
      while (i < lines.length && !(lines[i] ?? "").startsWith("```")) {
        buf.push(lines[i] ?? "");
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ type: "code", text: buf.join("\n") });
      continue;
    }
    if (line.startsWith(">")) {
      const buf: string[] = [];
      while (i < lines.length && (lines[i] ?? "").startsWith(">")) {
        buf.push((lines[i] ?? "").replace(/^>\s?/, ""));
        i += 1;
      }
      blocks.push({ type: "quote", text: buf.join(" ") });
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i] ?? "")) {
        items.push((lines[i] ?? "").replace(/^\s*[-*]\s+/, ""));
        i += 1;
      }
      blocks.push({ type: "ul", items });
      continue;
    }
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i] ?? "")) {
        items.push((lines[i] ?? "").replace(/^\s*\d+\.\s+/, ""));
        i += 1;
      }
      blocks.push({ type: "ol", items });
      continue;
    }
    const buf: string[] = [];
    while (
      i < lines.length &&
      (lines[i] ?? "").trim() &&
      !/^(#{1,6}\s|>|```|\s*[-*]\s|\s*\d+\.\s)/.test(lines[i] ?? "")
    ) {
      buf.push(lines[i] ?? "");
      i += 1;
    }
    blocks.push({ type: "p", text: buf.join(" ") });
  }
  return blocks;
}

function RichText({
  text,
  cites,
  onWiki,
  onCite,
}: {
  text: string;
  cites?: boolean;
  onWiki?: (target: string, heading?: string) => void;
  onCite?: (n: number) => void;
}) {
  const segments = inlineSegments(text, Boolean(cites));
  return (
    <>
      {segments.map((segment, index) => (
        <SegmentView key={index} segment={segment} onWiki={onWiki} onCite={onCite} />
      ))}
    </>
  );
}

function SegmentView({
  segment,
  onWiki,
  onCite,
}: {
  segment: Segment;
  onWiki?: (target: string, heading?: string) => void;
  onCite?: (n: number) => void;
}) {
  if (segment.type === "bold") return <strong>{segment.text}</strong>;
  if (segment.type === "code") return <code>{segment.text}</code>;
  if (segment.type === "wiki") {
    return (
      <button type="button" className="wiki" onClick={() => onWiki?.(segment.target, segment.heading)}>
        {segment.label}
      </button>
    );
  }
  if (segment.type === "cite") {
    return (
      <button type="button" className="cite" onClick={() => onCite?.(segment.n)}>
        {segment.n}
      </button>
    );
  }
  return <>{segment.text}</>;
}

export function MarkdownView({
  text,
  activeSlug,
  cites,
  onWiki,
  onCite,
}: {
  text: string;
  activeSlug?: string;
  cites?: boolean;
  onWiki?: (target: string, heading?: string) => void;
  onCite?: (n: number) => void;
}) {
  const blocks = blockify(text);
  return (
    <div className="md">
      {blocks.map((block, index) => {
        if (block.type === "h") {
          const Tag = block.level <= 1 ? "h1" : block.level === 2 ? "h2" : "h3";
          return (
            <Tag key={index} id={block.slug ? `h-${block.slug}` : undefined} className={block.slug && block.slug === activeSlug ? "heading-hit" : undefined}>
              <RichText text={block.text} onWiki={onWiki} />
            </Tag>
          );
        }
        if (block.type === "ul" || block.type === "ol") {
          const Tag = block.type;
          return (
            <Tag key={index}>
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>
                  <RichText text={item} cites={cites} onWiki={onWiki} onCite={onCite} />
                </li>
              ))}
            </Tag>
          );
        }
        if (block.type === "quote") {
          return (
            <blockquote key={index}>
              <RichText text={block.text} cites={cites} onWiki={onWiki} onCite={onCite} />
            </blockquote>
          );
        }
        if (block.type === "code") return <pre key={index}>{block.text}</pre>;
        return (
          <p key={index}>
            <RichText text={block.text} cites={cites} onWiki={onWiki} onCite={onCite} />
          </p>
        );
      })}
    </div>
  );
}
