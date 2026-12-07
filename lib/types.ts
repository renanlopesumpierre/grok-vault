export type RawFile = {
  path: string;
  content: string;
};

export type WikiLink = {
  target: string;
  heading?: string;
  label: string;
};

export type Section = {
  heading: string;
  slug: string;
  level: number;
  text: string;
};

export type Note = {
  path: string;
  title: string;
  aliases: string[];
  tags: string[];
  links: WikiLink[];
  sections: Section[];
  body: string;
};

export type Chunk = {
  id: string;
  path: string;
  title: string;
  heading: string;
  slug: string;
  text: string;
  tags: string[];
};

export type Vault = {
  notes: Note[];
  chunks: Chunk[];
  byPath: Map<string, Note>;
  byKey: Map<string, Note>;
};

export type ScoredChunk = {
  chunk: Chunk;
  score: number;
};

export type Excerpt = {
  id: string;
  path: string;
  title: string;
  heading: string;
  slug: string;
  text: string;
};

export type Citation = {
  n: number;
  path: string;
  title: string;
  heading: string;
  slug: string;
  excerpt: string;
};

export type Language = "en" | "pt";

export type AnswerResult = {
  mode: "demo" | "grok";
  model: string | null;
  answer: string;
  citations: Citation[];
  language: Language;
};

export type AskMode = "ask" | "summarize";
