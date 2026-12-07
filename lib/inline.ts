export type Segment =
  | { type: "text"; text: string }
  | { type: "bold"; text: string }
  | { type: "code"; text: string }
  | { type: "wiki"; target: string; heading?: string; label: string }
  | { type: "cite"; n: number };

export function inlineSegments(input: string, cites = false): Segment[] {
  const segments: Segment[] = [];
  let text = "";
  let i = 0;

  const flush = () => {
    if (text) {
      segments.push({ type: "text", text });
      text = "";
    }
  };

  while (i < input.length) {
    if (input.startsWith("**", i)) {
      const end = input.indexOf("**", i + 2);
      if (end !== -1) {
        flush();
        segments.push({ type: "bold", text: input.slice(i + 2, end) });
        i = end + 2;
        continue;
      }
    }

    if (input[i] === "`") {
      const end = input.indexOf("`", i + 1);
      if (end !== -1) {
        flush();
        segments.push({ type: "code", text: input.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    if (input.startsWith("[[", i)) {
      const end = input.indexOf("]]", i + 2);
      if (end !== -1) {
        flush();
        const inner = input.slice(i + 2, end);
        const pipe = inner.indexOf("|");
        const body = pipe === -1 ? inner : inner.slice(0, pipe);
        const label = pipe === -1 ? body : inner.slice(pipe + 1);
        const hash = body.indexOf("#");
        const target = (hash === -1 ? body : body.slice(0, hash)).trim();
        const heading = hash === -1 ? undefined : body.slice(hash + 1).trim();
        segments.push({
          type: "wiki",
          target,
          heading: heading || undefined,
          label: (label || target).trim(),
        });
        i = end + 2;
        continue;
      }
    }

    if (cites && input[i] === "[") {
      const match = /^\[(\d{1,2})\]/.exec(input.slice(i));
      if (match) {
        flush();
        segments.push({ type: "cite", n: Number(match[1]) });
        i += match[0].length;
        continue;
      }
    }

    text += input[i];
    i += 1;
  }

  flush();
  return segments;
}
