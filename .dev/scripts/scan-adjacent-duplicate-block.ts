import { type ArtefactFinding, BLOCK_LINES, TRIVIAL_LINE } from './merge-artefacts';

export function scanAdjacentDuplicateBlock(filePath: string, text: string): ArtefactFinding[] {
  const findings: ArtefactFinding[] = [];
  const lines = text.split('\n').map((l) => l.trim());
  let i = 0;
  while (i + 2 * BLOCK_LINES <= lines.length) {
    // Cheap gate first: the repeat must start with the same line.
    if (
      lines[i] !== lines[i + BLOCK_LINES] &&
      !(lines[i + BLOCK_LINES] === '' && lines[i] === lines[i + BLOCK_LINES + 1])
    ) {
      i++;
      continue;
    }
    const block = lines.slice(i, i + BLOCK_LINES);
    const substantive = new Set(block.filter((l) => l.length >= 4 && !TRIVIAL_LINE.has(l)));
    let matched = false;
    if (substantive.size >= 4) {
      for (const gap of [0, 1]) {
        const start = i + BLOCK_LINES + gap;
        if (gap === 1 && lines[i + BLOCK_LINES] !== '') continue;
        if (block.every((l, offset) => lines[start + offset] === l)) {
          findings.push({
            rule: 'duplicate-block',
            path: filePath,
            line: start + 1,
            detail: `${BLOCK_LINES}-line block identical to the block at line ${i + 1} (union merge kept both copies?)`,
          });
          i = start + BLOCK_LINES;
          matched = true;
          break;
        }
      }
    }
    if (!matched) i++;
  }
  return findings;
}
