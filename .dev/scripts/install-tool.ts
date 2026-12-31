import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  rmSync,
} from 'node:fs';
import path from 'node:path';
import type { ProvisionSourceBuild, ProvisionTool } from './provision-tools';
import { copyTree } from './provision-tools-copy-tree';
import { downloadVerified } from './provision-tools-download-verified';
import { extract } from './provision-tools-extract';
import { onPath } from './provision-tools-on-path';
import { runBuildStep } from './provision-tools-run-build-step';
import { sourceBuildCompiler } from './source-build-compiler';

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
