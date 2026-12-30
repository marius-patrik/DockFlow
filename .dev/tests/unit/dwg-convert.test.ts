import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
<<<<<<< HEAD
import { importDxf } from '@dockflow/plugin-vector/functions/illustrator/import-dxf';
=======
import { importDxf } from '@dockflow/plugin-pcb/functions/import-dxf';
>>>>>>> origin/agent/fix-final-devtools
import { convertDwgToDxf } from '../../../packages/server/src/convert-dwg-to-dxf';
import { DwgConvertError } from '../../../packages/server/src/dwg-convert';
import { dwg2dxfBin } from '../../../packages/server/src/dwg2dxf-bin';
import { isDwgBytes } from '../../../packages/server/src/is-dwg-bytes';

const DWG = Buffer.from('AC1032 fake dwg payload');

/** Committed real DWG fixture (provenance: ../fixtures/dwg/README.md);
 * DOCKFLOW_DWG_FIXTURE points the harness at another real DWG. */
const FIXTURE =
  process.env.DOCKFLOW_DWG_FIXTURE ??
  path.join(import.meta.dir, '..', 'fixtures', 'dwg', 'libredwg-line-2013.dwg');

/** The resolved dwg2dxf is runnable: an existing managed/env path, or
 * the bare name found on PATH. */
function dwg2dxfAvailable(): boolean {
  const bin = dwg2dxfBin();
  if (existsSync(bin)) return true;
  return (process.env.PATH ?? '')
    .split(path.delimiter)
    .some((dir) => dir && existsSync(path.join(dir, bin)));
}

async function fakeBin(script: string): Promise<{ bin: string; cleanup: () => Promise<void> }> {
  const dir = await mkdtemp(path.join(tmpdir(), 'dockflow-dwg-test-'));
  const bin = path.join(dir, 'dwg2dxf');
  await writeFile(bin, `#!/bin/sh\n${script}\n`);
  await chmod(bin, 0o755);
  return { bin, cleanup: () => rm(dir, { recursive: true, force: true }) };
}

describe('dwg-convert (row 57 LibreDWG)', () => {
  test('recognises AC10xx stamps only', () => {
    expect(isDwgBytes(DWG)).toBe(true);
    expect(isDwgBytes(Buffer.from('AC1009'))).toBe(true);
    expect(isDwgBytes(Buffer.from('not dwg'))).toBe(false);
    expect(isDwgBytes(Buffer.from('AC1'))).toBe(false);
  });

  test('bin resolution: env wins, PATH fallback', () => {
    expect(dwg2dxfBin('/opt/dwg2dxf')).toBe('/opt/dwg2dxf');
    expect(dwg2dxfBin('', () => false)).toBe('dwg2dxf');
    expect(dwg2dxfBin('', (c) => c.endsWith('tools/libredwg/dwg2dxf'))).toEndWith(
      'tools/libredwg/dwg2dxf',
    );
  });

  test('converts via dwg2dxf -o output input', async () => {
    const { bin, cleanup } = await fakeBin(
      'printf "0\\nSECTION\\n2\\nENTITIES\\n0\\nENDSEC\\n0\\nEOF\\n" > "$2"',
    );
    try {
      const dxf = await convertDwgToDxf(DWG, bin);
      expect(dxf).toContain('SECTION');
      expect(dxf).toContain('EOF');
    } finally {
      await cleanup();
    }
  });

  test('missing binary fails closed with actionable error', async () => {
    const error = await convertDwgToDxf(DWG, '/nonexistent/dwg2dxf').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(DwgConvertError);
    expect((error as DwgConvertError).code).toBe('missing');
    expect((error as Error).message).toContain('DWG2DXF_BIN');
  });

  test('non-DWG bytes rejected before spawning', async () => {
    const error = await convertDwgToDxf(Buffer.from('hello world'), '/bin/true').catch(
      (e: unknown) => e,
    );
    expect((error as DwgConvertError).code).toBe('invalid');
  });

  test('converter failure surfaces stderr detail', async () => {
    const { bin, cleanup } = await fakeBin('echo "bad dwg version" >&2; exit 3');
    try {
      const error = await convertDwgToDxf(DWG, bin).catch((e: unknown) => e);
      expect((error as DwgConvertError).code).toBe('failed');
      expect((error as Error).message).toContain('bad dwg version');
    } finally {
      await cleanup();
    }
  });
  // Real-file verification through the real convertDwgToDxf API and
  // the DXF importer it feeds. Runs wherever dwg2dxf is provisioned
  // (CI provisions it and sets DOCKFLOW_DWG_FIXTURE to the committed
  // fixture); an explicitly set fixture with no binary fails instead
  // of skipping, so a broken provisioning step cannot pass silently.
  test.skipIf(!dwg2dxfAvailable() && !process.env.DOCKFLOW_DWG_FIXTURE)(
    'real DWG file converts to DXF with entities and imports',
    async () => {
      const bytes = await readFile(FIXTURE);
      expect(isDwgBytes(bytes)).toBe(true);
      const dxf = await convertDwgToDxf(bytes);
      expect(dxf).toContain('SECTION');
      expect(dxf).toContain('ENTITIES');
      expect(dxf).toContain('LINE');
      const imported = importDxf(dxf, 'libredwg-line-2013');
      expect(imported.report.format).toBe('dxf');
      expect(imported.report.objects).toBeGreaterThanOrEqual(1);
      expect(imported.document.nodes.length).toBeGreaterThanOrEqual(1);
    },
  );
});
