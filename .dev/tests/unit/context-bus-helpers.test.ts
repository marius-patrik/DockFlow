import { describe, expect, test } from 'bun:test';
import { contextItemInput, contextRouter } from '../../../packages/server/src/context-bus';
import { languageForContextFile } from '../../../packages/server/src/context-bus/language-for-context-file';

describe('context bus helpers', () => {
  test('languageForContextFile maps known extensions and passes others through', () => {
    expect(languageForContextFile('packages/client/src/app.tsx')).toBe('tsx');
    expect(languageForContextFile('README.MD')).toBe('markdown');
    expect(languageForContextFile('script.py')).toBe('python');
    expect(languageForContextFile('data.parquet')).toBe('parquet');
    expect(languageForContextFile('Makefile')).toBe('makefile');
  });

  test('contextItemInput accepts a valid item and rejects unknown kinds', () => {
    const item = {
      id: 'item-1',
      kind: 'file',
      label: 'app.ts',
      source: { panelId: 'files', targetType: 'file' },
      ref: { path: 'packages/client/src/app.ts' },
      body: '',
      capturedAt: '2026-12-27T20:00:00.000Z',
    };
    expect(contextItemInput.parse(item)).toMatchObject(item);
    expect(() => contextItemInput.parse({ ...item, kind: 'secret' })).toThrow();
    expect(() => contextItemInput.parse({ ...item, label: '' })).toThrow();
  });

  test('contextRouter keeps procedure names and order', () => {
    const procedures = (
      contextRouter as unknown as { _def: { procedures: Record<string, unknown> } }
    )._def.procedures;
    expect(Object.keys(procedures)).toEqual(['prepare', 'capture', 'mentions', 'send']);
  });
});
