/**
 * Scratch paths for opening an Agent code block in the editor
 * (UX §20 Agent, TODO row 63): candidates under `.dockflow/snippets/`
 * with the extension matching the fence language, uniquified by suffix
 * so opening a block never overwrites an earlier snippet. The caller
 * probes candidates in order and writes the first free one (or reuses
 * one whose content already matches).
 */
const EXTENSIONS: Record<string, string> = {
  bash: 'sh',
  c: 'c',
  cpp: 'cpp',
  csharp: 'cs',
  css: 'css',
  go: 'go',
  html: 'html',
  java: 'java',
  javascript: 'js',
  js: 'js',
  json: 'json',
  jsx: 'jsx',
  kotlin: 'kt',
  markdown: 'md',
  md: 'md',
  php: 'php',
  py: 'py',
  python: 'py',
  rb: 'rb',
  ruby: 'rb',
  rs: 'rs',
  rust: 'rs',
  sh: 'sh',
  shell: 'sh',
  sql: 'sql',
  swift: 'swift',
  toml: 'toml',
  ts: 'ts',
  tsx: 'tsx',
  typescript: 'ts',
  xml: 'xml',
  yaml: 'yaml',
  yml: 'yaml',
  zsh: 'sh',
};

export function codeBlockScratchPaths(language: string | undefined, count = 20): string[] {
  const extension = EXTENSIONS[(language ?? '').toLowerCase()] ?? 'txt';
  return Array.from({ length: count }, (_, index) =>
    index === 0
      ? `.dockflow/snippets/agent-code.${extension}`
      : `.dockflow/snippets/agent-code-${index + 1}.${extension}`,
  );
}
