/** Length of the escape sequence starting `rest` (ESC first): CSI ends
 * at a final byte @-~, OSC at BEL or ST, SS3 is three bytes. */
function escapeSequenceLength(rest: string): number {
  const kind = rest[1];
  if (kind === '[') {
    let end = 2;
    while (end < rest.length) {
      const code = rest.charCodeAt(end);
      end += 1;
      if (code >= 0x40 && code <= 0x7e) break;
    }
    return end;
  }
  if (kind === ']') {
    for (let end = 2; end < rest.length; end += 1) {
      if (rest[end] === '\x07') return end + 1;
      if (rest[end] === '\x1b' && rest[end + 1] === '\\') return end + 2;
    }
    return rest.length;
  }
  return kind === 'O' ? Math.min(3, rest.length) : 1;
}

export interface CommandLineTracking {
  /** The line being typed, as far as plain input tracking can tell. */
  line: string;
  /** Lines submitted (Enter) by this chunk, in order. */
  committed: string[];
}

/**
 * Fold one raw PTY input chunk (xterm `onData`) into the typed command
 * line, for command history without shell integration. Handles printable
 * text, Backspace, Ctrl+C/U (abandon line), Ctrl+W (delete word) and
 * bracketed paste (content kept, markers dropped); other escape
 * sequences (arrows, function keys) are skipped, so shell-side history
 * recall is not reconstructed — OSC 633 `E` covers that when shell
 * integration is on.
 */
export function trackCommandLine(line: string, chunk: string): CommandLineTracking {
  let current = line;
  const committed: string[] = [];
  let index = 0;
  while (index < chunk.length) {
    const char = chunk[index] ?? '';
    if (char === '\x1b') {
      const rest = chunk.slice(index);
      const pasteStart = rest.startsWith('\x1b[200~');
      const pasteEnd = rest.startsWith('\x1b[201~');
      if (pasteStart || pasteEnd) {
        index += 6;
        continue;
      }
      // CSI / OSC / SS3 sequences: skip to their final byte.
      index += escapeSequenceLength(rest);
      continue;
    }
    if (char === '\r' || char === '\n') {
      committed.push(current);
      current = '';
    } else if (char === '\x7f' || char === '\x08') {
      current = current.slice(0, -1);
    } else if (char === '\x03' || char === '\x15') {
      current = '';
    } else if (char === '\x17') {
      current = current.replace(/\s+$/, '').replace(/\S+$/, '');
    } else if (char >= ' ' && char !== '\x7f') {
      current += char;
    }
    index += 1;
  }
  return { line: current, committed };
}
