import { strFromU8, unzipSync } from "fflate";
import type { RawFile } from "./types";

const MAX_FILES = 400;
const MAX_FILE_CHARS = 200_000;
const MAX_TOTAL_CHARS = 2_000_000;

export function safeMarkdownPath(input: string): string | null {
  const normalized = input.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!normalized || normalized.split("/").some((part) => !part || part === "." || part === ".." || part.startsWith("."))) {
    return null;
  }
  if (normalized.includes("__MACOSX/")) return null;
  if (!normalized.toLowerCase().endsWith(".md")) return null;
  return normalized;
}

export function stripCommonRoot(files: RawFile[]): RawFile[] {
  if (files.length < 2) return files;
  const parts = files.map((file) => file.path.split("/"));
  if (parts.some((part) => part.length < 2)) return files;
  const root = parts[0]?.[0];
  if (!root || parts.some((part) => part[0] !== root)) return files;
  return files.map((file) => ({ ...file, path: file.path.split("/").slice(1).join("/") }));
}

export function filesFromZip(data: Uint8Array): RawFile[] {
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(data);
  } catch {
    throw new Error("Could not read that zip.");
  }
  const files: RawFile[] = [];
  let total = 0;
  for (const [name, bytes] of Object.entries(entries)) {
    const safe = safeMarkdownPath(name);
    if (!safe) continue;
    const content = strFromU8(bytes);
    if (content.length > MAX_FILE_CHARS) continue;
    total += content.length;
    if (total > MAX_TOTAL_CHARS) break;
    files.push({ path: safe, content });
    if (files.length >= MAX_FILES) break;
  }
  const stripped = stripCommonRoot(files);
  if (stripped.length === 0) throw new Error("That zip has no Markdown notes.");
  return stripped.sort((a, b) => a.path.localeCompare(b.path));
}

export async function filesFromFileList(list: FileList): Promise<RawFile[]> {
  const files: RawFile[] = [];
  let total = 0;
  for (const file of Array.from(list)) {
    const relative = file.webkitRelativePath || file.name;
    const safe = safeMarkdownPath(relative);
    if (!safe) continue;
    if (file.size > MAX_FILE_CHARS) continue;
    const content = await file.text();
    total += content.length;
    if (total > MAX_TOTAL_CHARS) break;
    files.push({ path: safe, content });
    if (files.length >= MAX_FILES) break;
  }
  const stripped = stripCommonRoot(files);
  if (stripped.length === 0) throw new Error("No Markdown notes were found.");
  return stripped.sort((a, b) => a.path.localeCompare(b.path));
}
