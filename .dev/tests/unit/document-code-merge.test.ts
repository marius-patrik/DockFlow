import { describe, expect, test } from 'bun:test';
import { migratePinnedPanels } from '../../../packages/client/src/lib/migrate-pinned-panels';
import { resolveDocumentAppMode } from '../../../packages/client/src/lib/resolve-document-app-mode';

describe('resolveDocumentAppMode', () => {
  test('legacy Code panel restores in code mode', () => {
    expect(resolveDocumentAppMode('editor', 'rich')).toBe('code');
    expect(resolveDocumentAppMode('editor', null)).toBe('code');
  });

  test('Document always opens rich; persisted code never sticks', () => {
    expect(resolveDocumentAppMode('document', 'code')).toBe('rich');
    expect(resolveDocumentAppMode('document', 'rich')).toBe('rich');
  });

  test('junk resolves to rich', () => {
    expect(resolveDocumentAppMode('document', undefined)).toBe('rich');
    expect(resolveDocumentAppMode(null, 'CODE')).toBe('rich');
    expect(resolveDocumentAppMode(undefined, 42)).toBe('rich');
  });
});

describe('migratePinnedPanels', () => {
  test('editor becomes document, deduped, order preserved', () => {
    expect(migratePinnedPanels(['files', 'editor', 'flow', 'document'])).toEqual([
      'files',
      'document',
      'flow',
    ]);
    expect(migratePinnedPanels(['document', 'editor'])).toEqual(['document']);
  });

  test('junk entries drop, non-arrays empty', () => {
    expect(migratePinnedPanels(['files', 3, null, 'files'])).toEqual(['files']);
    expect(migratePinnedPanels('editor')).toEqual([]);
    expect(migratePinnedPanels(undefined)).toEqual([]);
  });
});
