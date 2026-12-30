import { describe, expect, test } from 'bun:test';
import { CAD_IMPORT_FORMATS } from '@dockflow/plugin-cad/functions/import/part-01';

/**
 * TODO row 58, decided 2026-12-28: CAD import is open
 * formats (STEP/IGES/STL + LibreDWG for DWG); proprietary native
 * formats are status-only, no licensed SDKs, no pending decisions.
 */
describe('CAD import open-formats policy', () => {
  test('open formats decode as solid/sketch/mesh', () => {
    for (const id of ['step', 'iges', 'stl', 'dxf', 'obj', 'ply', '3mf'] as const) {
      const format = CAD_IMPORT_FORMATS.find((entry) => entry.id === id);
      if (format === undefined) throw new Error(`CAD import format ${id} missing`);
      expect(['solid', 'sketch', 'mesh']).toContain(format.kind);
    }
  });

  test('proprietary formats are status-only with the decided note', () => {
    for (const format of CAD_IMPORT_FORMATS.filter((entry) => entry.kind === 'status')) {
      if (format.statusNote === undefined)
        throw new Error(`status format ${format.id} has no status note`);
      expect(format.statusNote).toContain('2026-12-28');
    }
  });
});
