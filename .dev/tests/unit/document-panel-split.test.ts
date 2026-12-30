import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tsStructure } from '../../scripts/ts-structure';

/**
 * God-file ratchet split (TODO row 28): DocumentPanel loading, save,
 * export and commands live in their own hook files; the panel stays
 * under the 800-line god-file threshold.
 */
const root = join(import.meta.dir, '..', '..', '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

describe('document panel split', () => {
  test('panel is under 800 lines and delegates to the extracted hooks', () => {
    const panelText = read('packages/client/src/panels/document-panel.tsx');
    const filePanelText = read('packages/client/src/panels/DocumentPanel-document-workspace.tsx');
    expect(panelText.split('\n').length).toBeLessThan(800);
    expect(filePanelText.split('\n').length).toBeLessThan(800);
    const panel = { calls: [...tsStructure(panelText).calls, ...tsStructure(filePanelText).calls] };
    for (const hook of [
      'useDocumentLoading',
      'useDocumentSave',
      'useDocumentExport',
      'useDocumentCommands',
    ]) {
      expect(panel.calls).toContain(hook);
    }
  });

  test('each extracted hook file exports its hook', () => {
    for (const [file, hook] of [
      ['document-loading', 'useDocumentLoading'],
      ['document-save', 'useDocumentSave'],
      ['document-export', 'useDocumentExport'],
      ['document-commands', 'useDocumentCommands'],
    ] as const) {
      expect(tsStructure(read(`packages/client/src/panels/${file}.ts`)).identifiers).toContain(
        hook,
      );
    }
  });
});
