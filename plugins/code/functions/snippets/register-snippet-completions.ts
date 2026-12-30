import type { CodeSnippet } from '@dockflow/plugin-code/functions/snippets/parse-code-snippets';
import type * as Monaco from 'monaco-editor';

/**
 * Monaco completion provider for user snippets
 * (`.vscode/dockflow.code-snippets`, parsed by parse-code-snippets).
 * Registered once per app session for every language; the snippet
 * list itself is a module cache the editor panel refreshes from the
 * files API, so editing the snippets file updates completions
 * without re-registering. Scope filters by model language.
 */
let userSnippets: readonly CodeSnippet[] = [];
let registered = false;

export function setUserSnippets(snippets: readonly CodeSnippet[]): void {
  userSnippets = snippets;
}

export function registerSnippetCompletions(monaco: typeof Monaco): void {
  if (registered) return;
  registered = true;
  monaco.languages.registerCompletionItemProvider('*', {
    provideCompletionItems(model, position) {
      const word = model.getWordUntilPosition(position);
      const range = {
        startLineNumber: position.lineNumber,
        endLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endColumn: word.endColumn,
      };
      const language = model.getLanguageId();
      const suggestions = userSnippets
        .filter((snippet) => snippet.scope.length === 0 || snippet.scope.includes(language))
        .flatMap((snippet) =>
          snippet.prefixes.map((prefix) => ({
            label: prefix,
            kind: monaco.languages.CompletionItemKind.Snippet,
            detail: snippet.description,
            documentation: snippet.body,
            insertText: snippet.body,
            insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            range,
          })),
        );
      return { suggestions };
    },
  });
}
