import { slugify } from "./text";
import type { Note, Section, WikiLink } from "./types";

type Meta = Record<string, string | string[]>;

function maskCode(input: string): string {
  return input.replace(/```[\s\S]*?```/g, " ").replace(/`[^`\n]*`/g, " ");
}

function asList(value: string | string[] | undefined): string[] {
  if (!value) return [];
  return (Array.isArray(value) ? value : [value]).map((item) => item.trim()).filter(Boolean);
}

function parseFrontmatter(block: string): Meta {
  const data: Meta = {};
  const lines = block.split("\n");
  let i = 0;
  while (i < lines.length) {
    const match = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(lines[i] ?? "");
    if (!match) {
      i += 1;
      continue;
    }
    const key = match[1] ?? "";
    const rest = (match[2] ?? "").trim();
    if (!rest) {
      const items: string[] = [];
      i += 1;
      while (i < lines.length && /^\s+-\s+/.test(lines[i] ?? "")) {
        items.push((lines[i] ?? "").replace(/^\s+-\s+/, "").trim());
        i += 1;
      }
      data[key] = items;
      continue;
    }
    if (rest.startsWith("[") && rest.endsWith("]")) {
      data[key] = rest
        .slice(1, -1)
        .split(",")
        .map((item) => item.trim().replace(/^["']|["']$/g, ""))
        .filter(Boolean);
    } else {
      data[key] = rest.replace(/^["']|["']$/g, "");
    }
    i += 1;
  }
  return data;
}

function splitFrontmatter(text: string): { meta: Meta; body: string } {
  if (!text.startsWith("---\n")) return { meta: {}, body: text };
  const end = text.indexOf("\n---", 4);
  if (end === -1) return { meta: {}, body: text };
  const block = text.slice(4, end);
  const after = text.slice(end + 4).replace(/^\n/, "");
  return { meta: parseFrontmatter(block), body: after };
}

export function extractLinks(body: string): WikiLink[] {
  const masked = maskCode(body);
  const links: WikiLink[] = [];
  const pattern = /\[\[([^\]|#]+)(?:#([^\]|]+))?(?:\|([^\]]+))?\]\]/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(masked))) {
    const target = (match[1] ?? "").trim();
    if (!target) continue;
    const heading = match[2]?.trim();
    const label = (match[3] || target).trim();
    links.push({ target, heading: heading || undefined, label });
  }
  return links;
}

export function extractTags(body: string, frontmatterTags: string[]): string[] {
  const masked = maskCode(body).replace(/^#{1,6}\s+.+$/gm, " ");
  const tags = new Set(frontmatterTags.map(cleanTag).filter(Boolean));
  const pattern = /(^|[\s([{])#([\p{L}\p{N}_/-]+)/gu;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(masked))) {
    const tag = cleanTag(match[2] ?? "");
    if (!tag) continue;
    if (/^[0-9a-f]{3}$|^[0-9a-f]{6}$/.test(tag)) continue;
    tags.add(tag);
  }
  return [...tags];
}

function cleanTag(value: string): string {
  return value.trim().replace(/^#/, "").toLowerCase();
}

export function splitSections(body: string): Section[] {
  const lines = body.split("\n");
  const collected: { level: number; heading: string; lines: string[] }[] = [];
  let current = { level: 0, heading: "", lines: [] as string[] };

  for (const line of lines) {
    const match = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (match) {
      collected.push(current);
      current = { level: match[1]?.length ?? 1, heading: (match[2] ?? "").trim(), lines: [] };
    } else {
      current.lines.push(line);
    }
  }
  collected.push(current);

  return collected
    .map((section) => ({
      level: section.level,
      heading: section.heading,
      slug: slugify(section.heading),
      text: section.lines.join("\n").trim(),
    }))
    .filter((section) => section.text.length > 0 || section.heading.length > 0);
}

function titleFromPath(filePath: string): string {
  const base = filePath.split("/").pop() ?? filePath;
  return base.replace(/\.md$/i, "");
}

function firstHeading(body: string): string | undefined {
  const match = /^#{1,6}\s+(.+)$/m.exec(body);
  return match?.[1]?.trim();
}

export function parseNote(filePath: string, raw: string): Note {
  const text = raw.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const { meta, body } = splitFrontmatter(text);
  const titleValue = meta.title;
  const title =
    (typeof titleValue === "string" && titleValue.trim()) || firstHeading(body) || titleFromPath(filePath);
  const aliases = asList(meta.aliases);
  const tags = extractTags(body, asList(meta.tags));
  return {
    path: filePath.replace(/\\/g, "/").replace(/^\.\//, ""),
    title,
    aliases,
    tags,
    links: extractLinks(body),
    sections: splitSections(body),
    body,
  };
}
