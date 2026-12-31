/**
 * Split Markdown into independently renderable blocks so a streaming
 * message re-renders only its tail block per token instead of
 * re-parsing the whole message (UX §10 perceived speed).
 *
 * A boundary is a blank line outside a fenced code block, except
 * where splitting would change meaning: a loose list (blank line
 * between items) stays one block so ordered numbering continues,
 * and consecutive blockquote paragraphs stay one block. Every
 * earlier block is byte-identical as tokens append, which is what
 * lets the renderer memoise it.
 */
export function splitMarkdownBlocks(text: string): string[] {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const blocks: string[] = [];
  let current: string[] = [];
  let inFence = false;

  const flush = () => {
    const block = current.join('\n').trim();
    if (block) blocks.push(block);
    current = [];
  };
  const lastNonBlank = () => {
    for (let i = current.length - 1; i >= 0; i--) {
      const line = current[i] ?? '';
      if (line.trim()) return line;
    }
    return '';
  };
  const isListItem = (line: string) => /^\s*([-*+]|\d+[.)])\s+/.test(line);
  const isQuote = (line: string) => /^\s*>/.test(line);

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index] ?? '';
    if (/^```/.test(line)) inFence = !inFence;
    if (!inFence && !line.trim() && current.some((entry) => entry.trim())) {
      // Look past the blank run: keep the block open when the next
      // content continues a loose list or a blockquote.
      let next = index + 1;
      while (next < lines.length && !(lines[next] ?? '').trim()) next++;
      const nextLine = lines[next] ?? '';
      const previous = lastNonBlank();
      const continuesList = isListItem(previous) && isListItem(nextLine);
      const continuesQuote = isQuote(previous) && isQuote(nextLine);
      if (continuesList || continuesQuote) {
        current.push(line);
        continue;
      }
      flush();
      continue;
    }
    current.push(line);
  }
  flush();
  return blocks;
}
