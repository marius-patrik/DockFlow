import { describe, expect, test } from 'bun:test';
import { fallbackDocumentSymbols } from '@dockflow/plugin-code/functions/editor-symbols/fallback-document-symbols';
import { scanSymbols } from '@dockflow/plugin-code/functions/outline';

describe('fallback document symbols (Go to Symbol without LSP)', () => {
  test('python defs and classes resolve with name columns', () => {
    const symbols = fallbackDocumentSymbols(
      'class Greeter:\n    def hello(self):\n        pass\n\nasync def main():\n    pass\n',
      'python',
    );
    expect(symbols.map((s) => [s.name, s.kind, s.line])).toEqual([
      ['Greeter', 'class', 1],
      ['hello', 'function', 2],
      ['main', 'function', 5],
    ]);
    expect(symbols[1]?.column).toBe(9);
  });

  test('rust and go declarations resolve', () => {
    expect(
      scanSymbols(
        'pub struct Point { x: i32 }\npub fn origin() -> Point { todo!() }\nimpl Point {}\n',
      ).map((s) => [s.name, s.kind]),
    ).toEqual([
      ['Point', 'struct'],
      ['origin', 'function'],
      ['Point', 'impl'],
    ]);
    expect(
      fallbackDocumentSymbols(
        'package main\n\nfunc main() {}\nfunc (s *Server) Start() {}\n',
        'go',
      ).map((s) => s.name),
    ).toEqual(['main', 'Start']);
  });

  test('markdown headings carry through; built-in-provider languages stay silent', () => {
    expect(
      fallbackDocumentSymbols('# Title\n\n## Section\n', 'markdown').map((s) => [s.name, s.line]),
    ).toEqual([
      ['Title', 1],
      ['Section', 3],
    ]);
    expect(fallbackDocumentSymbols('export function f() {}\n', 'typescript')).toEqual([]);
    expect(fallbackDocumentSymbols('{"a": 1}\n', 'json')).toEqual([]);
  });

  test('shell functions resolve', () => {
    expect(
      fallbackDocumentSymbols('build() {\n  echo hi\n}\n', 'shellscript').map((s) => s.name),
    ).toEqual(['build']);
  });
});
