#!/usr/bin/env bun
/**
 * Managed external-tool provisioning for a Dockflow host checkout.
 *
 * The server resolves these binaries env-override first, then the
 * managed copy under tools/<dir>/ (tool-path.ts), then PATH:
 *   libheif/heif-convert  HEIC/HEIF decode (image-decoders.ts)
 *   ffmpeg/ffmpeg         JPEG XL + JPEG 2000 + OpenEXR decode,
 *                         JPEG 2000 encode (image-decoders.ts,
 *                         image-jpeg2000.ts)
 *   libraw/dcraw_emu      camera RAW decode (image-decoders.ts)
 *   libredwg/dwg2dxf      DWG -> DXF import (dwg-convert.ts)
 *
 * Windows has no package-manager builds for libheif/LibRaw/LibreDWG,
 * so --install downloads pinned upstream/MSYS2 archives, verifies
 * each SHA-256 before extracting (fail-closed: a mismatch installs
 * nothing), and lays the binaries + their DLLs into tools/. ffmpeg
 * comes from winget (Gyan.FFmpeg) and is copied into tools/ffmpeg/
 * so managed resolution works even when the winget link dir is not
 * on the server process PATH. On macOS/Linux the distro packages
 * provide libheif/ffmpeg/LibRaw; --install verifies and names the
 * package to install instead of running a package manager with
 * sudo. LibreDWG has no Debian/Ubuntu package, so on Linux/macOS
 * --install builds dwg2dxf + dxf2dwg from the pinned, SHA-256
 * verified upstream source tarball (static libredwg, no sudo, no
 * system install) into tools/libredwg/; the build needs a C
 * compiler and make. $DOCKFLOW_PROVISION_JOBS caps make parallelism
 * (default 2).
 *
 * Usage:
 *   bun .dev/scripts/provision-tools.ts --check [--json] [tool...]
 *   bun .dev/scripts/provision-tools.ts --install [--json] [tool...]
 *   --tools-dir <dir>   default: $DOCKFLOW_TOOLS_DIR, else <repo>/tools
 * Exit 1 when any selected tool is missing or fails verification.
 * Self-contained (node/bun stdlib only) so a host can run a copy of
 * this one file against an existing checkout's tools/ directory.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';

export interface ProvisionArtifact {
  url: string;
  sha256: string;
  kind: 'zip' | 'msys2' | 'source';
}

/** Linux/macOS source build for tools with no distro package. */
export interface ProvisionSourceBuild {
  artifact: ProvisionArtifact;
  configureArgs: string[];
  /** Program names copied from the build tree into tools/<managedDir>. */
  programs: string[];
}

export interface ProvisionTool {
  id: 'libheif' | 'ffmpeg' | 'libraw' | 'libredwg';
  label: string;
  managedDir: string;
  binary: string;
  envVar: string;
  versionArgs: string[];
  /** Output pattern that proves the binary started (DLLs resolved). */
  versionPattern: RegExp;
  /** Windows download set; empty when winget provides the tool. */
  artifacts: ProvisionArtifact[];
  /** How the extracted staging tree maps into tools/<managedDir>. */
  layout: 'root' | 'libraw-bin' | 'msys2-bin' | 'winget';
  wingetId?: string;
  /** ffmpeg decoders the image pipeline requires. */
  requiredDecoders?: string[];
  /** ffmpeg encoders the image pipeline requires. */
  requiredEncoders?: string[];
  /** Pinned source build used by --install on Linux/macOS. */
  sourceBuild?: ProvisionSourceBuild;
  systemHint: string;
}

export const PROVISION_TOOLS: ProvisionTool[] = [
  {
    id: 'libheif',
    label: 'libheif heif-convert 1.23.7 (MSYS2 ucrt64)',
    managedDir: 'libheif',
    binary: 'heif-convert',
    envVar: 'DOCKFLOW_HEIF_CONVERT',
    versionArgs: ['--version'],
    versionPattern: /libheif|1\.23/,
    layout: 'msys2-bin',
    systemHint: 'install libheif-examples (Debian/Ubuntu) or libheif (Homebrew)',
    artifacts: [
      {
        url: 'https://repo.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-aom-3.15.3-1-any.pkg.tar.zst',
        sha256: '0fcdc93058a9b937e4f4faa0d6b03aa901c2ef568f5bb68ed88bd9c05a7a33f7',
        kind: 'msys2',
      },
      {
        url: 'https://repo.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-brotli-1.2.1-1-any.pkg.tar.zst',
        sha256: 'e3257d4303fc0aca4c64f702d4c8cd766a321351c5e61927631c30bfdf2e7536',
        kind: 'msys2',
      },
      {
        url: 'https://repo.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-crypto++-8.9.0-2-any.pkg.tar.zst',
        sha256: '34a524d2956926791a88f8fed87a0513dd2097c06325a111b241e9dc6da28193',
        kind: 'msys2',
      },
      {
        url: 'https://repo.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-dav1d-1.6.0-1-any.pkg.tar.zst',
        sha256: '48d6d7943488751181c31b24e2e183917efb452ea6a29bacf5174f622d303729',
        kind: 'msys2',
      },
      {
        url: 'https://repo.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-giflib-6.1.3-2-any.pkg.tar.zst',
        sha256: '13454826342505ddff8f38e2646bb1ce70ad3356778a8a0142815e6e4ac2ec4e',
        kind: 'msys2',
      },
      {
        url: 'https://repo.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-jbigkit-2.2-1-any.pkg.tar.zst',
        sha256: '19cca297cc393036972d6cef1c42e63271241a3334df4e573c980f05b2a825ad',
        kind: 'msys2',
      },
      {
        url: 'https://repo.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-kvazaar-2.3.2-1-any.pkg.tar.zst',
        sha256: '1f42ae66c7dd730a7ce8b93bd2fce4896e7b7bd46bb0d2b318c6dd55d5ae12ec',
        kind: 'msys2',
      },
      {
        url: 'https://repo.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-lcms2-2.20-1-any.pkg.tar.zst',
        sha256: '4e1d12047e72c63832f2b50c2fc87c7ec9d2e5a8bd40ce6e820ccbeedf2e7b8f',
        kind: 'msys2',
      },
      {
        url: 'https://repo.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-lerc-4.3.1-1-any.pkg.tar.zst',
        sha256: '80336f65b73bf6eaa3e84581dc1ddfce8b6bdba2f53031c128bb764501bf9ed0',
        kind: 'msys2',
      },
      {
        url: 'https://repo.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-libde265-1.1.3-2-any.pkg.tar.zst',
        sha256: '9efc7394d7f4afab0cafa00b85df7d36587d1568fc73a827affea5c681cd565a',
        kind: 'msys2',
      },
      {
        url: 'https://repo.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-libdeflate-1.27-1-any.pkg.tar.zst',
        sha256: 'eb22af2c0fa5c4873073fbc5f3741cc153a494d9e39fbadf33f0d8983f69bbe4',
        kind: 'msys2',
      },
      {
        url: 'https://repo.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-libgcc-16.2.0-8-any.pkg.tar.zst',
        sha256: '433e7e569d38ceae215c996aa60ed3c0a554c83e021799d942895ab2bf47f517',
        kind: 'msys2',
      },
      {
        url: 'https://repo.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-libheif-1.23.7-3-any.pkg.tar.zst',
        sha256: 'd64a71bca022d9b3c8124af5873bb883170a52e6eb18c68473e3b266ac0806f6',
        kind: 'msys2',
      },
      {
        url: 'https://repo.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-libjpeg-turbo-3.2.2-1-any.pkg.tar.zst',
        sha256: '9506260ab33fe5dcee87ae6832d8308f5978863ca968a2fdc6f8c5ceec434953',
        kind: 'msys2',
      },
      {
        url: 'https://repo.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-libpng-1.6.59-2-any.pkg.tar.zst',
        sha256: '6cc296f5029220e1a226c4bc50294212b20ab8fcabeb00b5a002667f4a882edc',
        kind: 'msys2',
      },
      {
        url: 'https://repo.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-libstdc++-16.2.0-8-any.pkg.tar.zst',
        sha256: '6da2ca3989e0f9c35ba9e7caad102a4d616d579985c68dd0f03169c950a524af',
        kind: 'msys2',
      },
      {
        url: 'https://repo.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-libtiff-4.7.2-3-any.pkg.tar.zst',
        sha256: 'cf201e11d006dac52dd20dd57fdef7fd5d03b3e4183735abc157537bf85492be',
        kind: 'msys2',
      },
      {
        url: 'https://repo.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-libwebp-1.6.0-1-any.pkg.tar.zst',
        sha256: '34ff8396c403d484c8777ad49ad0fc06dfb94fadf6f14bcf84d50c45bc6fd17e',
        kind: 'msys2',
      },
      {
        url: 'https://repo.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-libwinpthread-14.0.0.r861.g1ab7bf398-1-any.pkg.tar.zst',
        sha256: '4524960985a67245d4c7d2c6f4014e1bf329261edd8a254b7718360c5c779ded',
        kind: 'msys2',
      },
      {
        url: 'https://repo.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-libx264-0.165.r3222.b35605a-3-any.pkg.tar.zst',
        sha256: '10d3817153fc05832643ebc5da9aec940b4ae2d9dadb6643ac3c282985880434',
        kind: 'msys2',
      },
      {
        url: 'https://repo.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-openh264-2.7.0-1-any.pkg.tar.zst',
        sha256: 'e73f2c6dc5afdb69d98da8ca89d494f606e5f5b01768071132dab8f02950cfae',
        kind: 'msys2',
      },
      {
        url: 'https://repo.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-openjpeg2-2.5.4-2-any.pkg.tar.zst',
        sha256: '2a4c148052b6f8e47abe5e98b29fd8942e2e3c17722ff00f172b1630897a10b9',
        kind: 'msys2',
      },
      {
        url: 'https://repo.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-openjph-0.33.0-1-any.pkg.tar.zst',
        sha256: 'e060960d5d8b15276b42589726bcb1c9db36d566956d9645dfbe67380ad0386a',
        kind: 'msys2',
      },
      {
        url: 'https://repo.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-rav1e-0.8.1-1-any.pkg.tar.zst',
        sha256: '00a03a734f96f66405ad79bae2ffb1c5cf2b050ef90a4ffa508ddbfdb64c0fb1',
        kind: 'msys2',
      },
      {
        url: 'https://repo.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-svt-av1-4.3.1-1-any.pkg.tar.zst',
        sha256: 'ee06ad6b0d5bd4539ed7404fb2adb307e8323e50cb2387d33bb394268945335d',
        kind: 'msys2',
      },
      {
        url: 'https://repo.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-x265-4.4-1-any.pkg.tar.zst',
        sha256: '1ad04233ceaed4d46a4047ad0c81ea06bf4016ad487f6c3a3e39c60f18ba3721',
        kind: 'msys2',
      },
      {
        url: 'https://repo.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-xz-5.8.5-1-any.pkg.tar.zst',
        sha256: '7e4c5483916e2e8419c0804a570ddc1cf1e437f4ec88e245d8c4ebad8e30102d',
        kind: 'msys2',
      },
      {
        url: 'https://repo.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-zlib-1.4-1-any.pkg.tar.zst',
        sha256: '94df5f05fee0762ca2eb18a2c46e598f2223080dbec581c911a714a79e21528e',
        kind: 'msys2',
      },
      {
        url: 'https://repo.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-zstd-1.6.0-1-any.pkg.tar.zst',
        sha256: 'd3595d9ea9f2f8dc40c497c7386a4a666479833d9b46cc3a4ea8b70cf524e0e5',
        kind: 'msys2',
      },
    ],
  },
  {
    id: 'ffmpeg',
    label: 'ffmpeg with libjxl + jpeg2000 + exr decoders, libopenjpeg encoder (winget Gyan.FFmpeg)',
    managedDir: 'ffmpeg',
    binary: 'ffmpeg',
    envVar: 'DOCKFLOW_FFMPEG',
    versionArgs: ['-version'],
    versionPattern: /ffmpeg version/,
    layout: 'winget',
    wingetId: 'Gyan.FFmpeg',
    requiredDecoders: ['libjxl', 'jpeg2000', 'exr'],
    requiredEncoders: ['libopenjpeg'],
    systemHint: 'install ffmpeg built with libjxl + libopenjpeg (distro ffmpeg / Homebrew ffmpeg)',
    artifacts: [],
  },
  {
    id: 'libraw',
    label: 'LibRaw dcraw_emu 0.22.3 (official Win64 zip)',
    managedDir: 'libraw',
    binary: 'dcraw_emu',
    envVar: 'DOCKFLOW_DCRAW_EMU',
    versionArgs: [],
    versionPattern: /libraw|dcraw/i,
    layout: 'libraw-bin',
    systemHint: 'install libraw-bin (Debian/Ubuntu) or libraw (Homebrew)',
    artifacts: [
      {
        url: 'https://www.libraw.org/data/LibRaw-0.22.3-Win64.zip',
        sha256: '4e2213a0b10e32199a30b9114a61376cdb40f94df861262b4a6dca659701276b',
        kind: 'zip',
      },
    ],
  },
  {
    id: 'libredwg',
    label: 'LibreDWG dwg2dxf 0.15.9676 (official win64 zip / source build)',
    managedDir: 'libredwg',
    binary: 'dwg2dxf',
    envVar: 'DWG2DXF_BIN',
    versionArgs: ['--version'],
    versionPattern: /dwg2dxf|libredwg|0\.15/i,
    layout: 'root',
    systemHint:
      'run bun .dev/scripts/provision-tools.ts --install libredwg (pinned source build on Linux/macOS, needs a C compiler + make) or install libredwg (Homebrew)',
    artifacts: [
      {
        url: 'https://github.com/LibreDWG/libredwg/releases/download/0.15.9676/libredwg-0.15.9676-win64.zip',
        sha256: '11eb622829da9135f03d9c1b2f04058c0f0c3eaadbb3ea25668a7ab964d84628',
        kind: 'zip',
      },
    ],
    sourceBuild: {
      // SHA-256 from the release's own dist.sha256 asset.
      artifact: {
        url: 'https://github.com/LibreDWG/libredwg/releases/download/0.15.9676/libredwg-0.15.9676.tar.gz',
        sha256: '5793277331c827256452b77225ab4b0be8885b43352dd8cb203b9b130f7c25af',
        kind: 'source',
      },
      // Static libredwg so the copied programs run standalone from
      // tools/libredwg/ with no rpath or system library install.
      configureArgs: [
        '--disable-shared',
        '--enable-static',
        '--disable-bindings',
        '--disable-docs',
        '--disable-python',
        '--disable-plugins',
        '--disable-werror',
      ],
      // dxf2dwg is the DWG writer counterpart, provisioned with the
      // reader so DWG export work has its tool on the same host.
      programs: ['dwg2dxf', 'dxf2dwg'],
    },
  },
];

export function sha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

export function selectTools(ids: string[]): ProvisionTool[] {
  if (ids.length === 0) return PROVISION_TOOLS;
  const unknown = ids.filter((id) => !PROVISION_TOOLS.some((tool) => tool.id === id));
  if (unknown.length > 0) throw new Error(`unknown tool(s): ${unknown.join(', ')}`);
  return PROVISION_TOOLS.filter((tool) => ids.includes(tool.id));
}

export interface ToolStatus {
  id: string;
  ok: boolean;
  source: 'env' | 'managed' | 'path' | 'missing';
  bin: string;
  detail: string;
}

function binaryFile(tool: ProvisionTool, platform: string): string {
  return platform === 'win32' ? `${tool.binary}.exe` : tool.binary;
}

function onPath(name: string, env: Record<string, string | undefined>): string | null {
  const dirs = (env.PATH ?? '').split(path.delimiter).filter(Boolean);
  for (const dir of dirs) {
    const candidate = path.join(dir, name);
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

function runCapture(bin: string, args: string[]): { code: number | null; output: string } {
  const result = spawnSync(bin, args, { encoding: 'utf8', timeout: 30_000, input: '' });
  return {
    code: result.status,
    output: `${result.stdout ?? ''}${result.stderr ?? ''}${result.error ? String(result.error) : ''}`,
  };
}

export function checkTool(
  tool: ProvisionTool,
  toolsDir: string,
  env: Record<string, string | undefined> = process.env,
  platform: string = process.platform,
): ToolStatus {
  const file = binaryFile(tool, platform);
  const managed = path.join(toolsDir, tool.managedDir, file);
  const fromEnv = env[tool.envVar];
  const candidates: Array<[ToolStatus['source'], string]> = [
    ...(fromEnv ? [['env', fromEnv] as [ToolStatus['source'], string]] : []),
    ['managed', managed],
    ...(onPath(file, env)
      ? [['path', onPath(file, env) as string] as [ToolStatus['source'], string]]
      : []),
  ];
  for (const [source, bin] of candidates) {
    if (source !== 'env' && !existsSync(bin)) continue;
    const version = runCapture(bin, tool.versionArgs);
    if (!tool.versionPattern.test(version.output)) {
      return {
        id: tool.id,
        ok: false,
        source,
        bin,
        detail: `present but failed to run (exit ${version.code}): ${version.output.trim().split('\n')[0] ?? ''}`,
      };
    }
    if (tool.requiredDecoders) {
      const decoders = runCapture(bin, ['-hide_banner', '-decoders']).output;
      const missing = tool.requiredDecoders.filter(
        (decoder) => !new RegExp(`\\b${decoder}\\b`).test(decoders),
      );
      if (missing.length > 0) {
        return {
          id: tool.id,
          ok: false,
          source,
          bin,
          detail: `ffmpeg lacks required decoder(s): ${missing.join(', ')}`,
        };
      }
    }
    if (tool.requiredEncoders) {
      const encoders = runCapture(bin, ['-hide_banner', '-encoders']).output;
      const missing = tool.requiredEncoders.filter(
        (encoder) => !new RegExp(`\\b${encoder}\\b`).test(encoders),
      );
      if (missing.length > 0) {
        return {
          id: tool.id,
          ok: false,
          source,
          bin,
          detail: `ffmpeg lacks required encoder(s): ${missing.join(', ')}`,
        };
      }
    }
    return {
      id: tool.id,
      ok: true,
      source,
      bin,
      detail: version.output.trim().split('\n')[0] ?? 'ok',
    };
  }
  return {
    id: tool.id,
    ok: false,
    source: 'missing',
    bin: managed,
    detail: `not installed; ${tool.systemHint}, set ${tool.envVar}, or run provision-tools --install`,
  };
}

async function downloadVerified(artifact: ProvisionArtifact, dest: string): Promise<void> {
  const response = await fetch(artifact.url);
  if (!response.ok) throw new Error(`download failed ${response.status}: ${artifact.url}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const actual = sha256Hex(bytes);
  if (actual !== artifact.sha256) {
    throw new Error(
      `sha256 mismatch for ${artifact.url}: expected ${artifact.sha256}, got ${actual}; installing nothing`,
    );
  }
  writeFileSync(dest, bytes);
}

function extract(archive: string, staging: string): void {
  mkdirSync(staging, { recursive: true });
  // Windows bsdtar reads zip + zstd; GNU tar reads the MSYS2 zstd
  // packages; unzip covers zip where tar cannot.
  const tar = spawnSync('tar', ['-xf', archive, '-C', staging], { encoding: 'utf8' });
  if (tar.status === 0) return;
  const unzip = spawnSync('unzip', ['-o', '-q', archive, '-d', staging], { encoding: 'utf8' });
  if (unzip.status === 0) return;
  throw new Error(`could not extract ${path.basename(archive)}: ${tar.stderr || unzip.stderr}`);
}

function copyTree(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, entry.name);
    const dest = path.join(to, entry.name);
    if (entry.isDirectory()) copyTree(src, dest);
    else if (entry.isFile()) copyFileSync(src, dest);
  }
}

async function installDownloaded(tool: ProvisionTool, toolsDir: string): Promise<void> {
  const staging = path.join(toolsDir, `.provision-staging-${tool.id}`);
  const target = path.join(toolsDir, tool.managedDir);
  rmSync(staging, { recursive: true, force: true });
  mkdirSync(staging, { recursive: true });
  try {
    for (const [index, artifact] of tool.artifacts.entries()) {
      const archive = path.join(staging, `artifact-${index}`);
      console.log(`  download ${artifact.url}`);
      await downloadVerified(artifact, archive);
      extract(archive, path.join(staging, `x-${index}`));
      rmSync(archive, { force: true });
    }
    rmSync(target, { recursive: true, force: true });
    mkdirSync(target, { recursive: true });
    if (tool.layout === 'root') {
      copyTree(path.join(staging, 'x-0'), target);
    } else if (tool.layout === 'libraw-bin') {
      const roots = readdirSync(path.join(staging, 'x-0'));
      const binDir = roots
        .map((root) => path.join(staging, 'x-0', root, 'bin'))
        .find((candidate) => existsSync(path.join(candidate, 'dcraw_emu.exe')));
      if (!binDir) throw new Error('LibRaw archive has no bin/dcraw_emu.exe; installing nothing');
      copyTree(binDir, target);
    } else if (tool.layout === 'msys2-bin') {
      for (let index = 0; index < tool.artifacts.length; index++) {
        const binDir = path.join(staging, `x-${index}`, 'ucrt64', 'bin');
        if (!existsSync(binDir)) continue;
        for (const name of readdirSync(binDir)) {
          if (name.endsWith('.dll') || /^heif-(dec|enc|info)\.exe$/.test(name)) {
            copyFileSync(path.join(binDir, name), path.join(target, name));
          }
        }
      }
      // Upstream renamed heif-convert to heif-dec (same program);
      // the decoder plan spawns heif-convert.
      copyFileSync(path.join(target, 'heif-dec.exe'), path.join(target, 'heif-convert.exe'));
    }
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

function installFfmpegWinget(tool: ProvisionTool, toolsDir: string): void {
  const target = path.join(toolsDir, tool.managedDir);
  const localAppData = process.env.LOCALAPPDATA ?? '';
  const wingetLinks = path.join(localAppData, 'Microsoft', 'WinGet', 'Links', 'ffmpeg.exe');
  // lstat, not exists: the winget link is a symlink whose target a
  // restricted session may not traverse, but its presence still
  // proves the package is installed.
  const linkPresent = (() => {
    try {
      return lstatSync(wingetLinks).isSymbolicLink() || existsSync(wingetLinks);
    } catch {
      return false;
    }
  })();
  if (!linkPresent && !onPath('ffmpeg.exe', process.env)) {
    console.log(`  winget install ${tool.wingetId}`);
    const result = spawnSync(
      'winget',
      [
        'install',
        '--id',
        tool.wingetId as string,
        '-e',
        '--accept-source-agreements',
        '--accept-package-agreements',
      ],
      { encoding: 'utf8', timeout: 600_000 },
    );
    if (result.status !== 0 && !existsSync(wingetLinks)) {
      throw new Error(
        `winget install ${tool.wingetId} failed (exit ${result.status}): ${result.stderr || result.stdout || result.error?.message || 'no output'}`,
      );
    }
  }
  // Copy the real binary (winget Links is a symlink the server
  // process may not traverse) into the managed dir.
  const packagesDir = path.join(localAppData, 'Microsoft', 'WinGet', 'Packages');
  const packaged = existsSync(packagesDir)
    ? readdirSync(packagesDir)
        .filter((name) => name.startsWith('Gyan.FFmpeg'))
        .flatMap((name) => {
          const root = path.join(packagesDir, name);
          return readdirSync(root).map((inner) => path.join(root, inner, 'bin', 'ffmpeg.exe'));
        })
        .find((candidate) => existsSync(candidate))
    : undefined;
  const source = packaged ?? onPath('ffmpeg.exe', process.env);
  if (!source) throw new Error('ffmpeg not found after winget install; installing nothing');
  mkdirSync(target, { recursive: true });
  copyFileSync(source, path.join(target, 'ffmpeg.exe'));
}

function runBuildStep(
  label: string,
  bin: string,
  args: string[],
  cwd: string,
  env: Record<string, string> = {},
): void {
  const result = spawnSync(bin, args, {
    cwd,
    encoding: 'utf8',
    timeout: 1_800_000,
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, ...env },
  });
  if (result.status !== 0) {
    const output = `${result.stdout ?? ''}${result.stderr ?? ''}`.trim().split('\n');
    throw new Error(
      `${label} failed (exit ${result.status ?? result.error?.message ?? 'unknown'}):\n${output.slice(-20).join('\n')}`,
    );
  }
}

/** Prefer clang for source builds when present: measured on
 * LibreDWG 0.15's largest translation units, gcc cc1 peaks above
 * 3 GB RSS where clang stays under 1 GB, which decides whether a
 * small host or CI runner finishes the build at all. $CC wins. */
export function sourceBuildCompiler(
  env: Record<string, string | undefined> = process.env,
  probe: (bin: string) => boolean = (bin) =>
    spawnSync(bin, ['--version'], { encoding: 'utf8', timeout: 10_000 }).status === 0,
): string | undefined {
  if (env.CC) return env.CC;
  return probe('clang') ? 'clang' : undefined;
}

async function installSourceBuild(tool: ProvisionTool, toolsDir: string): Promise<void> {
  const build = tool.sourceBuild as ProvisionSourceBuild;
  const staging = path.join(toolsDir, `.provision-staging-${tool.id}`);
  const target = path.join(toolsDir, tool.managedDir);
  rmSync(staging, { recursive: true, force: true });
  mkdirSync(staging, { recursive: true });
  try {
    const archive = path.join(staging, 'source.tar.gz');
    console.log(`  download ${build.artifact.url}`);
    await downloadVerified(build.artifact, archive);
    const extracted = path.join(staging, 'src');
    extract(archive, extracted);
    rmSync(archive, { force: true });
    const roots = readdirSync(extracted);
    const root = roots.length === 1 ? path.join(extracted, roots[0] as string) : extracted;
    if (!existsSync(path.join(root, 'configure'))) {
      throw new Error(`${tool.id} source archive has no configure script; installing nothing`);
    }
    console.log(`  configure ${build.configureArgs.join(' ')}`);
    // CFLAGS -O1 without -g: LibreDWG's largest translation units
    // OOM small hosts at parallel -g -O2 (measured cc1 RSS >3 GB on
    // decode2.c); the managed converter needs no debug info and
    // -O1 conversion speed is ample.
    const compiler = sourceBuildCompiler();
    runBuildStep(`${tool.id} configure`, './configure', build.configureArgs, root, {
      CFLAGS: '-O1 -pipe',
      ...(compiler ? { CC: compiler } : {}),
    });
    const jobs = Math.max(1, Math.min(8, Number(process.env.DOCKFLOW_PROVISION_JOBS) || 2));
    // Library + the named programs only; examples/test trees are
    // most of the remaining compile time and ship nothing.
    console.log(`  make -j${jobs} (src + ${build.programs.join(' ')})`);
    runBuildStep(`${tool.id} make src`, 'make', [`-j${jobs}`, '-C', 'src'], root);
    runBuildStep(
      `${tool.id} make programs`,
      'make',
      [`-j${jobs}`, '-C', 'programs', ...build.programs],
      root,
    );
    // Stage the programs beside the target first so a missing
    // program installs nothing instead of a half-populated dir.
    const staged = path.join(staging, 'programs');
    mkdirSync(staged, { recursive: true });
    for (const program of build.programs) {
      const built = path.join(root, 'programs', program);
      if (!existsSync(built)) {
        throw new Error(`${tool.id} build produced no programs/${program}; installing nothing`);
      }
      copyFileSync(built, path.join(staged, program));
      chmodSync(path.join(staged, program), 0o755);
    }
    rmSync(target, { recursive: true, force: true });
    mkdirSync(target, { recursive: true });
    copyTree(staged, target);
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

export async function installTool(
  tool: ProvisionTool,
  toolsDir: string,
  platform: string = process.platform,
): Promise<void> {
  if (platform === 'win32') {
    if (tool.layout === 'winget') installFfmpegWinget(tool, toolsDir);
    else await installDownloaded(tool, toolsDir);
    return;
  }
  if ((platform === 'linux' || platform === 'darwin') && tool.sourceBuild) {
    await installSourceBuild(tool, toolsDir);
    return;
  }
  throw new Error(`${tool.id}: no managed download for ${platform}; ${tool.systemHint}`);
}

function defaultToolsDir(): string {
  if (process.env.DOCKFLOW_TOOLS_DIR) return process.env.DOCKFLOW_TOOLS_DIR;
  const scriptDir = path.dirname(new URL(import.meta.url).pathname);
  // In a checkout this file lives at .dev/scripts/; standalone copies
  // pass --tools-dir (or set DOCKFLOW_TOOLS_DIR) explicitly.
  return scriptDir.endsWith(path.join('.dev', 'scripts'))
    ? path.resolve(scriptDir, '..', '..', 'tools')
    : path.resolve(process.cwd(), 'tools');
}

async function main(argv: string[]): Promise<number> {
  const mode = argv.includes('--install') ? 'install' : 'check';
  const json = argv.includes('--json');
  const toolsDirArg = argv.indexOf('--tools-dir');
  const toolsDir =
    toolsDirArg >= 0 && argv[toolsDirArg + 1]
      ? path.resolve(argv[toolsDirArg + 1] as string)
      : defaultToolsDir();
  const ids = argv.filter((arg, index) => !arg.startsWith('--') && index !== toolsDirArg + 1);
  const tools = selectTools(ids);
  const statuses: ToolStatus[] = [];
  for (const tool of tools) {
    let status = checkTool(tool, toolsDir);
    if (mode === 'install' && !status.ok) {
      if (!json) console.log(`provision ${tool.id}: ${tool.label}`);
      try {
        await installTool(tool, toolsDir);
      } catch (error) {
        status = { ...status, detail: error instanceof Error ? error.message : String(error) };
        statuses.push(status);
        continue;
      }
      status = checkTool(tool, toolsDir);
    }
    statuses.push(status);
  }
  if (json) console.log(JSON.stringify({ toolsDir, mode, statuses }, null, 2));
  else {
    for (const status of statuses) {
      console.log(
        `${status.ok ? 'ok  ' : 'FAIL'} ${status.id} [${status.source}] ${status.bin} — ${status.detail}`,
      );
    }
  }
  return statuses.every((status) => status.ok) ? 0 : 1;
}

if (import.meta.main) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (error) => {
      console.error(error instanceof Error ? error.message : String(error));
      process.exit(1);
    },
  );
}
