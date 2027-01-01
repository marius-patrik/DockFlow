export interface TerminalProfile {
  name: string;
  path: string;
  args: string[];
  /** Working directory for local terminals; empty = workspace root. */
  cwd: string;
  /** Extra environment for local terminals (over the allowlisted base). */
  env: Record<string, string>;
}

const MAX_PROFILES = 32;
const MAX_ARGS = 16;
const MAX_ARG_CHARS = 256;
const MAX_ENV = 32;
const ENV_KEY = /^[A-Za-z_][A-Za-z0-9_]*$/;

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

/** Split profile words after the path into argv, `cwd=` and `env:` parts. */
function classifyProfileWords(words: string[]): Pick<TerminalProfile, 'args' | 'cwd' | 'env'> {
  const args: string[] = [];
  const env: Record<string, string> = {};
  let cwd = '';
  for (const word of words) {
    if (word.startsWith('cwd=')) {
      cwd = word.slice('cwd='.length).slice(0, MAX_ARG_CHARS);
    } else if (word.startsWith('env:')) {
      const pair = word.slice('env:'.length);
      const pairEquals = pair.indexOf('=');
      const key = pairEquals > 0 ? pair.slice(0, pairEquals) : '';
      if (ENV_KEY.test(key) && Object.keys(env).length < MAX_ENV) {
        env[key] = pair.slice(pairEquals + 1).slice(0, MAX_ARG_CHARS);
      }
    } else if (args.length < MAX_ARGS && !word.includes('\0')) {
      args.push(word.slice(0, MAX_ARG_CHARS));
    }
  }
  return { args, cwd, env };
}

/**
 * Parse the `terminal.profiles` text form: semicolon-separated
 * `name=path [args...] [cwd=<dir>] [env:KEY=value ...]` entries
 * (contract `.agents/requirements/vscode-terminal-profiles.md`). `cwd=` and
 * `env:` tokens are pulled out of the argv wherever they appear after
 * the path; quote values containing spaces. Junk entries are dropped,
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
    profiles.push({ name, path, ...classifyProfileWords(words.slice(1)) });
  }
  return profiles;
}
