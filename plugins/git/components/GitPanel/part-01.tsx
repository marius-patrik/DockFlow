import 'react-diff-view/style/index.css';
import type { GitDiffSelection } from '../../functions/git-diff-request';

export type SelectedDiff = GitDiffSelection;

export const languageByExtension: Record<string, string> = {
  ts: 'typescript',
  tsx: 'typescript',
  js: 'javascript',
  jsx: 'javascript',
  json: 'json',
  md: 'markdown',
  css: 'css',
  html: 'html',
  rs: 'rust',
  py: 'python',
  toml: 'ini',
  yaml: 'yaml',
  yml: 'yaml',
  sql: 'sql',
  sh: 'shell',
};

export function languageFor(path: string): string {
  return languageByExtension[path.split('.').pop()?.toLowerCase() ?? ''] ?? 'plaintext';
}
