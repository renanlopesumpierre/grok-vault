import fs from "node:fs";
import path from "node:path";
import type { RawFile } from "./types";

export function readVaultDir(root: string): RawFile[] {
  const absolute = path.resolve(root);
  const files: RawFile[] = [];

  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith(".")) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === "node_modules") continue;
        walk(full);
        continue;
      }
      if (!entry.isFile() || !entry.name.toLowerCase().endsWith(".md")) continue;
      const relative = path.relative(absolute, full).split(path.sep).join("/");
      files.push({ path: relative, content: fs.readFileSync(full, "utf8") });
    }
  };

  walk(absolute);
  files.sort((a, b) => a.path.localeCompare(b.path));
  return files;
}
