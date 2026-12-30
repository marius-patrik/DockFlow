import { LANGUAGE_BY_EXTENSION, LANGUAGE_BY_FILENAME } from '@dockflow/lib/github-code';

/** Monaco language id for a repository path ('plaintext' fallback). */
export function monacoLanguageForPath(path: string): string {
  const name = path.split('/').pop()?.toLowerCase() ?? '';
  if (LANGUAGE_BY_FILENAME[name]) return LANGUAGE_BY_FILENAME[name];
  const extension = name.includes('.') ? (name.split('.').pop() ?? '') : '';
  return LANGUAGE_BY_EXTENSION[extension] ?? 'plaintext';
}
