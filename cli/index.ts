import path from "node:path";
import { pathToFileURL } from "node:url";
import { handleAsk } from "../lib/answer";
import { readGrokEnv, type GrokEnv } from "../lib/config";
import { readVaultDir } from "../lib/disk";
import { buildIndex, search } from "../lib/search";
import { buildVault, resolveNote } from "../lib/vault";

type IO = {
  log?: (line: string) => void;
  error?: (line: string) => void;
  env?: GrokEnv;
  fetchImpl?: typeof fetch;
  cwd?: string;
};

type Parsed =
  | { ok: true; command: "ask" | "search" | "summarize" | "notes" | "help"; vault: string; text: string }
  | { ok: false; message: string };

function parseArgs(argv: string[], cwd: string): Parsed {
  const args = [...argv];
  if (args.length === 0 || args.includes("--help") || args.includes("-h")) {
    return { ok: true, command: "help", vault: "", text: "" };
  }
  const command = args.shift() ?? "";
  if (command !== "ask" && command !== "search" && command !== "summarize" && command !== "notes") {
    return { ok: false, message: `Unknown command "${command}". Try: ask, search, summarize, notes.` };
  }
  let vault = path.resolve(cwd, "sample-vault");
  const rest: string[] = [];
  while (args.length > 0) {
    const token = args.shift() ?? "";
    if (token === "--vault") {
      const value = args.shift();
      if (!value) return { ok: false, message: "Missing the path after --vault." };
      vault = path.resolve(cwd, value);
      continue;
    }
    rest.push(token);
  }
  return { ok: true, command, vault, text: rest.join(" ").trim() };
}

const HELP = `Grok Vault

  npm run cli -- ask "How does a critique run?"
  npm run cli -- search "grid"
  npm run cli -- summarize "Harbor reading room"
  npm run cli -- notes
  npm run cli -- ask --vault /path/to/vault "question"

The default vault is ./sample-vault. Without XAI_API_KEY, answers are assembled from the notes. With a key, Grok writes them via https://api.x.ai/v1.`;

export async function runCli(argv: string[], io: IO = {}): Promise<number> {
  const log = io.log ?? console.log;
  const error = io.error ?? console.error;
  const parsed = parseArgs(argv, io.cwd ?? process.cwd());
  if (!parsed.ok) {
    error(parsed.message);
    return 1;
  }
  if (parsed.command === "help") {
    log(HELP);
    return 0;
  }

  let files;
  try {
    files = readVaultDir(parsed.vault);
  } catch {
    error(`Could not read a vault at ${parsed.vault}`);
    return 1;
  }
  if (files.length === 0) {
    error(`No Markdown notes in ${parsed.vault}`);
    return 1;
  }

  const vault = buildVault(files);
  const index = buildIndex(vault);

  if (parsed.command === "notes") {
    for (const note of vault.notes) {
      log(`${note.title}`);
      log(`  ${note.path}`);
      if (note.tags.length) log(`  ${note.tags.map((tag) => `#${tag}`).join(" ")}`);
    }
    return 0;
  }

  if (!parsed.text) {
    error(`Add the text to ${parsed.command}.`);
    return 1;
  }

  if (parsed.command === "search") {
    const hits = search(index, parsed.text, 8);
    if (hits.length === 0) {
      log("No passage matched.");
      return 0;
    }
    hits.forEach((hit, position) => {
      log(`${position + 1}. ${hit.chunk.title} — ${hit.chunk.heading}`);
      log(`   ${hit.chunk.path}`);
      log(`   ${hit.chunk.text.replace(/\s+/g, " ").slice(0, 180)}`);
    });
    return 0;
  }

  if (parsed.command === "summarize") {
    const note =
      resolveNote(vault, parsed.text) ??
      vault.notes.find((item) => item.path === parsed.text || item.title.toLowerCase() === parsed.text.toLowerCase());
    if (!note) {
      error(`No note matches "${parsed.text}".`);
      return 1;
    }
    const outcome = await handleAsk(
      {
        question: `Summarize ${note.title}`,
        mode: "summarize",
        excerpts: [
          {
            id: note.path,
            path: note.path,
            title: note.title,
            heading: note.title,
            slug: "",
            text: note.body.slice(0, 8000),
          },
        ],
      },
      io.env ?? readGrokEnv(),
      io.fetchImpl,
    );
    if (!outcome.ok) {
      error(outcome.error);
      return 1;
    }
    log(outcome.result.answer);
    return 0;
  }

  const hits = search(index, parsed.text, 6);
  const outcome = await handleAsk(
    {
      question: parsed.text,
      mode: "ask",
      excerpts: hits.map((hit) => ({
        id: hit.chunk.id,
        path: hit.chunk.path,
        title: hit.chunk.title,
        heading: hit.chunk.heading,
        slug: hit.chunk.slug,
        text: hit.chunk.text.slice(0, 1800),
      })),
    },
    io.env ?? readGrokEnv(),
    io.fetchImpl,
  );
  if (!outcome.ok) {
    error(outcome.error);
    return 1;
  }
  log(outcome.result.answer);
  if (outcome.result.citations.length) {
    log("");
    log("Sources");
    for (const citation of outcome.result.citations) {
      const heading = citation.heading && citation.heading !== citation.title ? ` — ${citation.heading}` : "";
      log(`${citation.n}. ${citation.title}${heading}`);
      log(`   ${citation.path}`);
    }
  }
  return 0;
}

const entry = process.argv[1];
if (entry && import.meta.url === pathToFileURL(entry).href) {
  runCli(process.argv.slice(2)).then((code) => {
    process.exit(code);
  });
}
