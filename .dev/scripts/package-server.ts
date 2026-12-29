/**
 * Stage and archive a Dockflow server release asset
 * (.agents/notes/plans/release-assets.md): Bun runtime binary + bundled
 * server.js + web client (dist/) + runtime files + native sidecars.
 *
 * Why not `bun build --compile`: compiled executables cannot resolve
 * --external packages at runtime (verified 2026-12-27: "Cannot find
 * package 'sharp' from '/$bunfs/root/...'"), and the native packages
 * (watcher/sharp/dugite/ripgrep/embedded-postgres) cannot be embedded.
 * So the archive ships the platform Bun binary, the server bundle
 * with those packages external, and their full dependency closure
 * under node_modules/ beside it; `dockflow-server` is the launcher.
 *
 * Usage:
 *   bun .dev/scripts/package-server.ts --server-js <path> --bun-binary <path> \
 *     --name <asset-base-name> --out-dir <dir>
 * Produces <out-dir>/<name>.tar.gz (Windows: <name>.zip via bsdtar).
 */
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';

/** Packages kept external to the server bundle; keep in sync with
 *  the --external flags in .github/workflows/release.yml. */
export const SERVER_EXTERNAL_PACKAGES = [
  '@parcel/watcher',
  'sharp',
  'dugite',
  '@vscode/ripgrep',
  'embedded-postgres',
  'clipper2-wasm',
  'harfbuzzjs',
  '@napi-rs/canvas', // pdfjs optional native canvas
] as const;

/** Runtime files beside the bundled server.js: spawned processes
 *  (cad kernel, mock ACP agent — resolvers in packages/server/src/cad-kernel.ts
 *  and packages/server/src/acp/mock-agent-path.ts probe these archive paths)
 *  and the checked-in DB migrations a packaged host applies. They
 *  live under packages/server/src/ (runtime, never .dev/scripts/ or .dev/ops/).
 *  [repo-relative source, archive-relative destination] */
export const RUNTIME_FILES = [
  ['packages/server/src/cad/kernel.py', 'cad/kernel.py'],
  ['packages/server/src/acp/mock-agent.ts', 'acp/mock-agent.ts'],
  ['packages/server/src/db/migrations', 'db/migrations'],
] as const;

export interface SidecarClosure {
  /** Package names to copy from node_modules, sorted. */
  packages: string[];
  /** Required packages absent from node_modules. */
  missingRequired: string[];
}

/**
 * Dependency closure of the external packages: required deps must
 * exist, optional deps (the per-platform native packages) are copied
 * only when installed for this platform.
 */
export function collectSidecarClosure(
  modulesDir: string,
  roots: readonly string[] = SERVER_EXTERNAL_PACKAGES,
): SidecarClosure {
  const packages = new Set<string>();
  const missingRequired = new Set<string>();
  const queue: Array<{ name: string; required: boolean }> = roots.map((name) => ({
    name,
    required: true,
  }));
  while (queue.length > 0) {
    const { name, required } = queue.shift() as { name: string; required: boolean };
    if (packages.has(name)) continue;
    const manifestPath = path.join(modulesDir, name, 'package.json');
    if (!existsSync(manifestPath)) {
      if (required) missingRequired.add(name);
      continue;
    }
    packages.add(name);
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
      dependencies?: Record<string, string>;
      optionalDependencies?: Record<string, string>;
    };
    for (const dep of Object.keys(manifest.dependencies ?? {})) {
      queue.push({ name: dep, required: true });
    }
    for (const dep of Object.keys(manifest.optionalDependencies ?? {})) {
      queue.push({ name: dep, required: false });
    }
  }
  return { packages: [...packages].sort(), missingRequired: [...missingRequired].sort() };
}

const root = path.resolve(import.meta.dir, '../..');

function copyIfExists(from: string, to: string, missing: string[]): void {
  if (!existsSync(from)) {
    missing.push(path.relative(root, from));
    return;
  }
  // Resolve a symlinked package root, but preserve symlinks inside
  // the tree: dugite's git libexec is ~170 symlinks to one binary,
  // and dereferencing them inflates the archive by ~700 MB.
  cpSync(realpathSync(from), to, { recursive: true, dereference: false });
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const option = (name: string): string => {
    const at = args.indexOf(name);
    const value = at === -1 ? undefined : args[at + 1];
    if (!value) throw new Error(`missing ${name}`);
    return value;
  };
  const serverJs = path.resolve(option('--server-js'));
  const bunBinary = path.resolve(option('--bun-binary'));
  const name = option('--name');
  const outDir = path.resolve(option('--out-dir'));
  const isWindows = process.platform === 'win32';
  const staging = path.join(outDir, name);
  rmSync(staging, { recursive: true, force: true });
  mkdirSync(staging, { recursive: true });

  const missing: string[] = [];
  cpSync(serverJs, path.join(staging, 'server.js'));
  cpSync(bunBinary, path.join(staging, isWindows ? 'bun.exe' : 'bun'));
  if (!isWindows) chmodSync(path.join(staging, 'bun'), 0o755);
  const launcher = isWindows
    ? '@echo off\r\nsetlocal\r\ncd /d "%~dp0"\r\n"%~dp0bun.exe" server.js %*\r\n'
    : '#!/bin/sh\ncd "$(dirname "$0")" || exit 1\nexec ./bun server.js "$@"\n';
  const launcherPath = path.join(staging, isWindows ? 'dockflow-server.cmd' : 'dockflow-server');
  writeFileSync(launcherPath, launcher);
  if (!isWindows) chmodSync(launcherPath, 0o755);

  copyIfExists(path.join(root, 'dist'), path.join(staging, 'dist'), missing);
  for (const [from, to] of RUNTIME_FILES) {
    mkdirSync(path.join(staging, path.dirname(to)), { recursive: true });
    copyIfExists(path.join(root, from), path.join(staging, to), missing);
  }
  copyIfExists(path.join(root, 'settings.json'), path.join(staging, 'settings.json'), missing);
  copyIfExists(path.join(root, '.env.example'), path.join(staging, '.env.example'), missing);
  copyIfExists(path.join(root, 'README.md'), path.join(staging, 'README.md'), missing);
  copyIfExists(
    path.join(root, '.agents/notes/plans/release-assets.md'),
    path.join(staging, 'RELEASE.md'),
    missing,
  );

  const modulesDir = path.join(root, 'node_modules');
  const closure = collectSidecarClosure(modulesDir, [
    ...SERVER_EXTERNAL_PACKAGES,
    '@agentclientprotocol/sdk',
  ]);
  for (const pkg of closure.packages) {
    copyIfExists(path.join(modulesDir, pkg), path.join(staging, 'node_modules', pkg), missing);
  }
  console.log(`package-server: sidecars copied: ${closure.packages.join(', ')}`);
  const allMissing = [...missing, ...closure.missingRequired];
  if (allMissing.length > 0) {
    console.warn(`package-server: MISSING (reported, not silent): ${allMissing.join(', ')}`);
  }

  const archive = path.join(outDir, `${name}.${isWindows ? 'zip' : 'tar.gz'}`);
  // bsdtar (System32) on Windows writes zip when the name ends in
  // .zip with -a; Git Bash's GNU tar cannot, so name it explicitly.
  const tarBin = isWindows
    ? path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')
    : 'tar';
  const tarArgs = isWindows
    ? [tarBin, '-a', '-cf', archive, '-C', outDir, name]
    : [tarBin, '-czf', archive, '-C', outDir, name];
  const proc = Bun.spawnSync(tarArgs, { stdout: 'inherit', stderr: 'inherit' });
  if (proc.exitCode !== 0) throw new Error(`tar failed with exit code ${proc.exitCode}`);
  rmSync(staging, { recursive: true, force: true });
  console.log(`package-server: ${archive}`);
}
