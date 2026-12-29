import { describe, expect, test } from 'bun:test';
import { chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  convertDwgToDxf,
  DwgConvertError,
  dwg2dxfBin,
  isDwgBytes,
} from '../../../packages/server/src/dwg-convert';

const DWG = Buffer.from('AC1032 fake dwg payload');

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
    expect(dwg2dxfBin(undefined, () => false)).toBe('dwg2dxf');
    expect(dwg2dxfBin(undefined, (c) => c.endsWith('tools/libredwg/dwg2dxf'))).toEndWith(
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
  // Row 69: real-file verification runs when a real DWG fixture and the
  // provisioned dwg2dxf binary are present (DOCKFLOW_DWG_FIXTURE=/path.dwg);
  // without them the missing-binary test above is the honest evidence.
  test.skipIf(!process.env.DOCKFLOW_DWG_FIXTURE)(
    'real DWG file converts to DXF with entities',
    async () => {
      const bytes = await readFile(process.env.DOCKFLOW_DWG_FIXTURE as string);
      expect(isDwgBytes(bytes)).toBe(true);
      const dxf = await convertDwgToDxf(bytes);
      expect(dxf).toContain('SECTION');
      expect(dxf).toContain('ENTITIES');
    },
  );
});
