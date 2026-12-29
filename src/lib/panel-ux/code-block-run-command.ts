/**
 * Run command for an Agent code block (UX §20 Agent panel): only
 * languages with a plain interpreter invocation are runnable, and
 * the command names the exact scratch snippet that was written, so
 * the confirmation the user approves is the command that runs in
 * the terminal. Anything else returns null and shows no Run action.
 */
const INTERPRETERS: Record<string, string> = {
  bash: 'bash',
  go: 'go run',
  javascript: 'node',
  js: 'node',
  jsx: 'bun run',
  lua: 'lua',
  perl: 'perl',
  php: 'php',
  pl: 'perl',
  py: 'python3',
  python: 'python3',
  r: 'Rscript',
  rb: 'ruby',
  ruby: 'ruby',
  sh: 'bash',
  shell: 'bash',
  swift: 'swift',
  ts: 'bun run',
  tsx: 'bun run',
  typescript: 'bun run',
  zsh: 'zsh',
};

export function codeBlockRunCommand(
  language: string | undefined,
  snippetPath: string,
): string | null {
  const interpreter = INTERPRETERS[(language ?? '').trim().toLowerCase()];
  if (!interpreter || !snippetPath.trim()) return null;
  const quoted = `'${snippetPath.replaceAll("'", `'\\''`)}'`;
  return `${interpreter} ${quoted}`;
}
