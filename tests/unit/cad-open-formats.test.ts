import { describe, expect, test } from 'bun:test';
import { CAD_IMPORT_FORMATS } from '@/lib/cad/import/part-01';

/**
 * TODO row 58, decided by Patrik 2026-12-28: CAD import is open
 * formats (STEP/IGES/STL + LibreDWG for DWG); proprietary native
 * formats are status-only, no licensed SDKs, no pending decisions.
 */
describe('CAD import open-formats policy', () => {
  test('open formats are real decoders, not status', () => {
    for (const id of ['step', 'iges', 'stl', 'dxf', 'obj', 'ply', '3mf'] as const) {
      const format = CAD_IMPORT_FORMATS.find((entry) => entry.id === id);
      expect(format?.kind).not.toBe('status');
    }
  });

  test('proprietary formats are status-only with the decided note', () => {
    for (const format of CAD_IMPORT_FORMATS.filter((entry) => entry.kind === 'status')) {
      expect(format.statusNote).toContain('2026-12-28');
      expect(format.statusNote).not.toMatch(/decision pending|needs a .* decision/i);
    }
  });
});
