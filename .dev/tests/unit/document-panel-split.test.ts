import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * God-file ratchet split (TODO row 28): DocumentPanel loading, save,
 * export and commands live in their own hook files; the panel stays
 * under the 800-line god-file threshold.
 */
const root = join(import.meta.dir, '..', '..', '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

describe('document panel split', () => {
  test('panel is under 800 lines and delegates to the extracted hooks', () => {
    const panel = read('packages/client/src/panels/DocumentPanel.tsx');
    expect(panel.split('\n').length).toBeLessThan(800);
    for (const hook of [
      'useDocumentLoading',
      'useDocumentSave',
      'useDocumentExport',
      'useDocumentCommands',
    ]) {
      expect(panel).toContain(`${hook}({`);
    }
  });

  test('each extracted hook file exports its hook', () => {
    expect(read('packages/client/src/panels/document-loading.ts')).toContain(
      'export function useDocumentLoading',
    );
    expect(read('packages/client/src/panels/document-save.ts')).toContain(
      'export function useDocumentSave',
    );
    expect(read('packages/client/src/panels/document-export.ts')).toContain(
      'export function useDocumentExport',
    );
    expect(read('packages/client/src/panels/document-commands.ts')).toContain(
      'export function useDocumentCommands',
    );
  });
});
