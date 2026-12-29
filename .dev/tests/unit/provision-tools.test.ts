import { describe, expect, test } from 'bun:test';
import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { checkTool, PROVISION_TOOLS, selectTools, sha256Hex } from '../../scripts/provision-tools';

describe('provision-tools manifest', () => {
  test('covers the four decoder tools with managed dirs the server resolves', () => {
    expect(PROVISION_TOOLS.map((tool) => `${tool.managedDir}/${tool.binary}`)).toEqual([
      'libheif/heif-convert',
      'ffmpeg/ffmpeg',
      'libraw/dcraw_emu',
      'libredwg/dwg2dxf',
    ]);
  });

  test('every download is pinned https with a sha256', () => {
    for (const tool of PROVISION_TOOLS) {
      for (const artifact of tool.artifacts) {
        expect(artifact.url).toStartWith('https://');
        expect(artifact.sha256).toMatch(/^[0-9a-f]{64}$/);
      }
    }
    const libheif = PROVISION_TOOLS.find((tool) => tool.id === 'libheif');
    // libheif.dll imports its codec DLLs at load time; the MSYS2
    // closure is the whole set, not just the libheif package.
    expect(libheif?.artifacts.length).toBeGreaterThan(20);
    expect(libheif?.artifacts.some((a) => a.url.includes('libde265'))).toBe(true);
  });

  test('selectTools rejects unknown ids', () => {
    expect(selectTools(['libredwg']).map((t) => t.id)).toEqual(['libredwg']);
    expect(() => selectTools(['nope'])).toThrow(/unknown tool/);
  });

  test('sha256Hex matches the known empty digest', () => {
    expect(sha256Hex(new Uint8Array())).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
  });

  test('checkTool reports missing plainly and verifies a runnable managed copy', async () => {
    const toolsDir = await mkdtemp(path.join(tmpdir(), 'dockflow-provision-test-'));
    try {
      const dwg = PROVISION_TOOLS.find((tool) => tool.id === 'libredwg');
      if (!dwg) throw new Error('libredwg tool missing');
      const missing = checkTool(dwg, toolsDir, { PATH: '' }, 'linux');
      expect(missing.ok).toBe(false);
      expect(missing.source).toBe('missing');
      expect(missing.detail).toContain('DWG2DXF_BIN');

      const dir = path.join(toolsDir, 'libredwg');
      await Bun.$`mkdir -p ${dir}`.quiet();
      const bin = path.join(dir, 'dwg2dxf');
      await writeFile(bin, '#!/bin/sh\necho "dwg2dxf 0.15.9676"\n');
      await chmod(bin, 0o755);
      const present = checkTool(dwg, toolsDir, { PATH: '' }, 'linux');
      expect(present.ok).toBe(true);
      expect(present.source).toBe('managed');
      expect(present.detail).toContain('0.15.9676');
    } finally {
      await rm(toolsDir, { recursive: true, force: true });
    }
  });
});
