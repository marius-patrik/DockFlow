import type { CodeSnippet } from './parse-code-snippets';

export let userSnippets: readonly CodeSnippet[] = [];

export function replaceUserSnippets(next: readonly CodeSnippet[]): void {
  userSnippets = next;
}
