# Grok Vault

Grok Vault lets you ask questions about an Obsidian vault: a folder of Markdown notes. Search runs on your machine. Grok writes the answer from the passages it is given, in the language of the question, and every claim can be opened back at the note and heading it came from.

The index is local on purpose. Keyword search (BM25) and a TF-IDF cosine pass are fused with reciprocal rank fusion, so a question still finds a note when the wording is not exact. Grok is the part that reads those passages and answers. Without an API key the same screen runs in demo mode on a bundled sample vault, and nothing is sent to the API.

![Grok Vault answering a question from the sample vault, with the cited note open](docs/screenshot.png)

## Run it

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. The sample vault loads by itself. Try "What margin do we use for A4 posters?", "How does a critique run?", or "Como se escreve um briefing?". A citation opens that note at the heading.

Leave `XAI_API_KEY` empty in `.env.local` for demo mode. Put a key there, restart, and the same questions are answered by Grok.

## Connect a vault

In the browser, use **Open folder**, **Open zip**, or drop a `.zip` on the window. Only `.md` files are indexed. Hidden files and `.obsidian` are skipped. The vault stays in the browser. A question sends the retrieved passages to the server, and the server calls Grok only when `XAI_API_KEY` is set.

From the terminal, point at any folder of notes:

```bash
npm run cli -- notes
npm run cli -- search "grid"
npm run cli -- ask "How does a critique run?"
npm run cli -- summarize "Harbor reading room"
npm run cli -- ask --vault /path/to/your/vault "What did we decide about the grid?"
```

The default folder is `sample-vault`.

## Demo mode and a real key

| | Demo mode (no key) | `XAI_API_KEY` set |
| --- | --- | --- |
| Sample vault and your own notes | Indexed locally | Indexed locally |
| Search, wikilinks, tags, headings | Yes | Yes |
| Who writes the answer | The app stitches sentences from the retrieved notes | Grok (`grok-4.7` unless `XAI_MODEL` is set) |
| Network | No call to the xAI API | `POST https://api.x.ai/v1/chat/completions` |

Demo answers are labeled as demo mode. They are not presented as model output.

## Environment

Copy `.env.example` to `.env.local`. Do not commit a key.

| Variable | Required | Purpose |
| --- | --- | --- |
| `XAI_API_KEY` | No | Key from the [xAI console](https://console.x.ai/). Empty means demo mode. |
| `XAI_MODEL` | No | Defaults to `grok-4.7`, the flagship chat model in the [model docs](https://docs.x.ai/docs/models) checked on 2026-12-07. |
| `XAI_REASONING_EFFORT` | No | Defaults to `low`. `grok-4.7` also accepts `medium`, `high`, and `xhigh`. Its own default, if the field is omitted, is `high`. |

On Vercel, import the repo as a Next.js project and set the same variables. No database and no other service. `app/api/ask` allows up to 60 seconds for a Grok response.

## Stack

- Next.js, React, and TypeScript
- Local hybrid retrieval: BM25 and TF-IDF cosine, merged with reciprocal rank fusion. This is not a neural embedding model.
- Note parsing for YAML frontmatter, `[[wikilinks]]`, `#tags`, and headings
- Grok through the OpenAI-compatible endpoint `https://api.x.ai/v1/chat/completions`
- A CLI (`tsx cli/index.ts`) that shares the indexer and the answer path with the web app
- The typeface is Helvetica Now Display, then Helvetica, Arial, and sans-serif. The font file is not shipped.

## Sample vault

`sample-vault` is a fictional studio notebook called Atelier North. It is labeled as sample data in the app and in the notes. The projects, roles, and figures are invented. It is not a real company.

## Tests

```bash
npm test
```

## License

MIT. See [LICENSE](LICENSE).
