export interface BlameLine {
  line: number;
  hash: string;
  author: string;
  /** Author time, epoch seconds. */
  time: number;
  summary: string;
}

const MAX_LINES = 20_000;
const HEADER = /^([0-9a-f]{40}) \d+ (\d+) \d+$/;

/** Parse `git blame --porcelain` into one entry per final line. */
export function parseBlamePorcelain(output: string): BlameLine[] {
  const lines: BlameLine[] = [];
  const commits = new Map<string, { author: string; time: number; summary: string }>();
  let current: { hash: string; line: number } | null = null;
  let author = '';
  let time = 0;
  let summary = '';
  for (const raw of output.split('\n')) {
    const header = HEADER.exec(raw);
    if (header?.[1] && header[2]) {
      current = { hash: header[1], line: Number(header[2]) };
      const known = commits.get(current.hash);
      author = known?.author ?? '';
      time = known?.time ?? 0;
      summary = known?.summary ?? '';
      continue;
    }
    if (!current) continue;
    if (raw.startsWith('author ')) author = raw.slice(7);
    else if (raw.startsWith('author-time ')) time = Number(raw.slice(12)) || 0;
    else if (raw.startsWith('summary ')) summary = raw.slice(8);
    else if (raw.startsWith('\t')) {
      commits.set(current.hash, { author, time, summary });
      lines.push({ line: current.line, hash: current.hash, author, time, summary });
      if (lines.length >= MAX_LINES) break;
      current = null;
    }
  }
  return lines;
}
