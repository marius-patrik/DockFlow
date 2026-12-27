import path from 'node:path';

const LANGUAGE_BY_EXTENSION: Record<string, string> = {
  ts: 'typescript',
  tsx: 'typescriptreact',
  mts: 'typescript',
  cts: 'typescript',
  js: 'javascript',
  jsx: 'javascriptreact',
  mjs: 'javascript',
  cjs: 'javascript',
  json: 'json',
  jsonc: 'json',
  html: 'html',
  htm: 'html',
  css: 'css',
  scss: 'scss',
  less: 'less',
  md: 'markdown',
  mdx: 'markdown',
  rs: 'rust',
  toml: 'toml',
  yaml: 'yaml',
  yml: 'yaml',
  sh: 'shell',
  bash: 'shell',
  zsh: 'shell',
  sql: 'sql',
  py: 'python',
  go: 'go',
  java: 'java',
  c: 'c',
  h: 'c',
  cpp: 'cpp',
  hpp: 'cpp',
  cs: 'csharp',
  rb: 'ruby',
  php: 'php',
  swift: 'swift',
  kt: 'kotlin',
  xml: 'xml',
  svg: 'xml',
  env: 'dotenv',
  example: 'dotenv',
  gitignore: 'ignore',
  dockerignore: 'ignore',
  txt: 'plaintext',
};

export function languageForFile(rel: string): string {
  const base = path.posix.basename(rel);
  if (base === 'Dockerfile') return 'dockerfile';
  if (base === '.gitignore' || base === '.dockerignore') return 'ignore';
  if (base === '.env.example') return 'dotenv';
  const ext = path.posix.extname(base).slice(1).toLowerCase();
  return LANGUAGE_BY_EXTENSION[ext] ?? 'plaintext';
}
