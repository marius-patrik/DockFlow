import type { CodeSnippet } from './parse-code-snippets';
import { replaceUserSnippets } from './user-snippets';

export function setUserSnippets(snippets: readonly CodeSnippet[]): void {
  replaceUserSnippets(snippets);
}
