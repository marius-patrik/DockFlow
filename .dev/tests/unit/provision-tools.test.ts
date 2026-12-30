import { describe, expect, test } from 'bun:test';
import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { checkTool } from '../../scripts/check-tool';
import { installTool } from '../../scripts/install-tool';
import { PROVISION_TOOLS } from '../../scripts/provision-tools';
import { selectTools } from '../../scripts/select-tools';
import { sha256Hex } from '../../scripts/sha256-hex';
import { sourceBuildCompiler } from '../../scripts/source-build-compiler';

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
    expect(libheif?.artifacts.length).toBe(29);
    expect(libheif?.artifacts.some((a) => a.url.includes('libde265'))).toBe(true);
  });

  test('libredwg Linux/macOS install is a pinned source build of dwg2dxf + dxf2dwg', async () => {
    const dwg = PROVISION_TOOLS.find((tool) => tool.id === 'libredwg');
    if (!dwg?.sourceBuild) throw new Error('libredwg source build missing');
    expect(dwg.sourceBuild.artifact.url).toStartWith('https://github.com/LibreDWG/libredwg/');
    expect(dwg.sourceBuild.artifact.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(dwg.sourceBuild.programs).toEqual(['dwg2dxf', 'dxf2dwg']);
    expect(dwg.sourceBuild.configureArgs).toContain('--disable-shared');
    // Tools without a source build still refuse a managed Linux
    // download and name the system package instead.
    const libheif = PROVISION_TOOLS.find((tool) => tool.id === 'libheif');
    if (!libheif) throw new Error('libheif tool missing');
    await expect(installTool(libheif, '/nonexistent-tools', 'linux')).rejects.toThrow(
      /no managed download for linux/,
    );
  });

  test('source builds prefer clang, honour $CC, fall back to default cc', () => {
    expect(sourceBuildCompiler({}, () => true)).toBe('clang');
    expect(sourceBuildCompiler({}, () => false)).toBeUndefined();
    expect(sourceBuildCompiler({ CC: 'gcc-13' }, () => true)).toBe('gcc-13');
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
