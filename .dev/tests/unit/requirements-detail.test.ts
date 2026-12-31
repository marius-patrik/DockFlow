import { describe, expect, test } from 'bun:test';
import {
  detailFindings,
  stripChecklistDetail,
  stripRowDetail,
} from '../../scripts/requirements-detail';

const resolve = (candidate: string) =>
  candidate === 'packages/client/src/lib/sheet-model.ts'
    ? 'plugins/sheet/functions/sheet-model.ts'
    : candidate.startsWith('packages/')
      ? candidate
      : null;

describe('requirements implementation detail', () => {
  test('row strip removes slice, date, branch, path and count detail', () => {
    const row =
      '- [x] Zoom fit — slice 24, unit tests 2026-12-27 (`packages/client/src/lib/cad/zoom.ts`, agent/foo-bar, 535/718 checked)';
    const next = stripRowDetail(row);
    expect(next).toBe('- [x] Zoom fit — unit tests');
  });

  test('behaviour numbers survive', () => {
    const row = '- [ ] KiCad 7/8 files open and upgrade; 16/9 aspect, top 10 items';
    expect(stripRowDetail(row)).toBe(row);
    expect(detailFindings('x.md', row, () => true)).toEqual([]);
  });

  test('dead prose paths rewrite to the unique current location', () => {
    const text = 'Engine in `packages/client/src/lib/sheet-model.ts` today.\n';
    expect(stripChecklistDetail(text, resolve)).toContain(
      '`plugins/sheet/functions/sheet-model.ts`',
    );
  });

  test('gate flags slice refs and restated counts', () => {
    const text = '- [x] Thing — slice 3\n\nCounts: 12 checked / 3 open\n';
    const kinds = detailFindings('x.md', text, () => true).map((f) => f.kind);
    expect(kinds).toContain('slice-ref');
    expect(kinds).toContain('restated-count');
  });
});
