import { describe, expect, test } from 'bun:test';
import { resolveStatusItemDetail } from '../../../packages/client/src/lib/resolve-status-item-detail';

describe('resolveStatusItemDetail', () => {
  test('detail rows explain the item, title falls back to the label', () => {
    expect(
      resolveStatusItemDetail({
        label: 'SQL read-only',
        detail: {
          description: ' Toggle in the Database menu. ',
          rows: [
            { label: ' Mode ', value: ' Read-only ' },
            { label: 'Effect', value: 'Writes are refused' },
          ],
        },
      }),
    ).toEqual({
      title: 'SQL read-only',
      description: 'Toggle in the Database menu.',
      rows: [
        { label: 'Mode', value: 'Read-only' },
        { label: 'Effect', value: 'Writes are refused' },
      ],
    });
  });

  test('explicit title wins and blank rows drop, real rows stay', () => {
    expect(
      resolveStatusItemDetail({
        label: 'Branch',
        detail: {
          title: 'Git branch',
          rows: [
            { label: '', value: 'main' },
            { label: 'Ahead', value: '2' },
            { label: 'Behind', value: '  ' },
          ],
        },
      }),
    ).toEqual({ title: 'Git branch', description: null, rows: [{ label: 'Ahead', value: '2' }] });
  });

  test('description alone is a detail; nothing to explain resolves null', () => {
    expect(
      resolveStatusItemDetail({ label: 'Sync', detail: { description: 'All changes saved.' } }),
    ).toEqual({ title: 'Sync', description: 'All changes saved.', rows: [] });
    expect(resolveStatusItemDetail({ label: 'Sync' })).toBeNull();
    expect(resolveStatusItemDetail({ label: 'Sync', detail: { rows: [] } })).toBeNull();
  });
});
