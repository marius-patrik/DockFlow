export interface TerminalProfile {
  name: string;
  path: string;
  args: string[];
}

const MAX_PROFILES = 32;
const MAX_ARGS = 16;
const MAX_ARG_CHARS = 256;

/** Split one profile command into argv words; quotes group one word. */
function splitCommandWords(command: string): string[] {
  const words: string[] = [];
  let current = '';
  let quote: string | null = null;
  let started = false;
  for (const char of command) {
    if (quote) {
      if (char === quote) quote = null;
      else current += char;
    } else if (char === '"' || char === "'") {
      quote = char;
      started = true;
    } else if (/\s/.test(char)) {
      if (started || current) words.push(current);
      current = '';
      started = false;
    } else {
      current += char;
    }
  }
  if (started || current) words.push(current);
  return words;
}

/**
 * Parse the `terminal.profiles` text form: semicolon-separated
 * `name=path [args...]` entries (contract
 * `docs/plans/vscode-terminal-profiles.md`). Junk entries are dropped,
 * the first definition of a name wins, caps bound the result.
 */
export function parseTerminalProfiles(value: unknown): TerminalProfile[] {
  if (typeof value !== 'string') return [];
  const profiles: TerminalProfile[] = [];
  const seen = new Set<string>();
  for (const entry of value.split(';')) {
    if (profiles.length >= MAX_PROFILES) break;
    const equals = entry.indexOf('=');
    if (equals < 0) continue;
    const name = entry.slice(0, equals).trim();
    const words = splitCommandWords(entry.slice(equals + 1).trim());
    const path = words[0] ?? '';
    if (!name || !path || seen.has(name)) continue;
    seen.add(name);
    profiles.push({
      name,
      path,
      args: words
        .slice(1, 1 + MAX_ARGS)
        .map((arg) => arg.slice(0, MAX_ARG_CHARS))
        .filter((arg) => !arg.includes('\0')),
    });
  }
  return profiles;
}
