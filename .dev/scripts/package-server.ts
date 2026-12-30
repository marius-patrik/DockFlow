/**
 * Stage and archive a Dockflow server release asset
 * (.agents/requirements/release-assets.md): Bun runtime binary + bundled
 * server.js + web client (dist/) + runtime files + native sidecars.
 * Packaging is fail-closed: every manifest entry below is required,
 * and a missing runtime file, sidecar or staged path aborts before
 * any archive is written — a partial server never ships.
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
  ['packages/server/src/db/migrate.ts', 'db/migrate.ts'],
] as const;

/**
 * Non-code files the archive carries beside server.js:
 * [repo-relative source, archive-relative destination]. `LICENSE`
 * ships with every redistributed archive; `settings.yaml` is the
 * canonical settings schema (the client bundles it, the archive
 * copy is the operator-readable source); `.data/resourcepacks/`
 * is the built-in profile/theme data the server mirrors user
 * profiles beside (`.data/user-profiles/` is runtime state and
 * never ships — packaging copies the tracked resourcepacks tree
 * only, so a checkout's user data cannot leak into a release).
 */
export const ARCHIVE_FILES = [
  ['dist', 'dist'],
  ['LICENSE', 'LICENSE'],
  ['settings.yaml', 'settings.yaml'],
  ['.env.example', '.env.example'],
  ['README.md', 'README.md'],
  ['.agents/requirements/release-assets.md', 'RELEASE.md'],
  ['.data/resourcepacks', '.data/resourcepacks'],
] as const;

/** Packages copied into the archive's node_modules: the bundle
 *  externals plus the raw runtime files' imports (mock ACP agent,
 *  packaged migrator). */
export const SIDECAR_PACKAGES = [
  ...SERVER_EXTERNAL_PACKAGES,
  '@agentclientprotocol/sdk',
  'pg',
] as const;

/** Archive paths a complete server must contain after staging. */
export const REQUIRED_ARCHIVE_PATHS = [
  'server.js',
  'dist/index.html',
  'LICENSE',
  'settings.yaml',
  '.env.example',
  'README.md',
  'RELEASE.md',
  '.data/resourcepacks',
  'cad/kernel.py',
  'acp/mock-agent.ts',
  'db/migrations/meta/_journal.json',
  'db/migrate.ts',
  'node_modules/pg/package.json',
] as const;

/** Staged paths from REQUIRED_ARCHIVE_PATHS absent under `staging`. */
export function missingArchivePaths(staging: string): string[] {
  return REQUIRED_ARCHIVE_PATHS.filter((entry) => !existsSync(path.join(staging, entry)));
}

/** Throw naming every missing piece; packaging writes no archive. */
export function assertArchiveComplete(missing: readonly string[]): void {
  if (missing.length > 0)
    throw new Error(
      `package-server: incomplete archive, refusing to package; missing: ${[...missing].sort().join(', ')}`,
    );
}

export interface SidecarClosure {
  /** Package names to copy into the archive's node_modules, sorted. */
  packages: string[];
  /** Resolved on-disk directory per package in `packages`. */
  resolved: Record<string, string>;
  /** Required packages that could not be resolved. */
  missingRequired: string[];
}

/**
 * Resolve a package the way the server itself would from `fromDir`:
 * walk up looking in each ancestor's node_modules. Bun's isolated
 * workspace install puts server-only deps under
 * packages/server/node_modules (symlinks into the root .bun store,
 * where a package's own deps are its siblings), so resolving
 * transitive deps from the parent package's real directory finds
 * them; root-only deps (embedded-postgres) resolve by walking up
 * to the root node_modules.
 */
function resolvePackageDir(name: string, fromDir: string): string | null {
  let dir = path.resolve(fromDir);
  for (;;) {
    const candidate = path.join(dir, 'node_modules', name);
    if (existsSync(path.join(candidate, 'package.json'))) return realpathSync(candidate);
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

/**
 * Dependency closure of the external packages, resolved from
 * `fromDir` (the server workspace): required deps must exist,
 * optional deps (the per-platform native packages) are copied
 * only when installed for this platform. The archive's
 * node_modules is flat, so the first resolved copy of a name wins.
 */
export function collectSidecarClosure(
  fromDir: string,
  roots: readonly string[] = SERVER_EXTERNAL_PACKAGES,
): SidecarClosure {
  const packages = new Set<string>();
  const resolved: Record<string, string> = {};
  const missingRequired = new Set<string>();
  const queue: Array<{ name: string; required: boolean; fromDir: string }> = roots.map((name) => ({
    name,
    required: true,
    fromDir,
  }));
  while (queue.length > 0) {
    const {
      name,
      required,
      fromDir: resolveFrom,
    } = queue.shift() as {
      name: string;
      required: boolean;
      fromDir: string;
    };
    if (packages.has(name)) continue;
    const packageDir = resolvePackageDir(name, resolveFrom);
    if (!packageDir) {
      if (required) missingRequired.add(name);
      continue;
    }
    packages.add(name);
    resolved[name] = packageDir;
    const manifest = JSON.parse(readFileSync(path.join(packageDir, 'package.json'), 'utf8')) as {
      dependencies?: Record<string, string>;
      optionalDependencies?: Record<string, string>;
    };
    for (const dep of Object.keys(manifest.dependencies ?? {})) {
      queue.push({ name: dep, required: true, fromDir: packageDir });
    }
    for (const dep of Object.keys(manifest.optionalDependencies ?? {})) {
      queue.push({ name: dep, required: false, fromDir: packageDir });
    }
  }
  return {
    packages: [...packages].sort(),
    resolved,
    missingRequired: [...missingRequired].sort(),
  };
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
  const launchers: Array<[string, string]> = [
    ['dockflow-server', 'server.js'],
    ['dockflow-migrate', 'db/migrate.ts'],
  ];
  for (const [name_, entry] of launchers) {
    const launcher = isWindows
      ? `@echo off\r\nsetlocal\r\ncd /d "%~dp0"\r\n"%~dp0bun.exe" ${entry} %*\r\n`
      : `#!/bin/sh\ncd "$(dirname "$0")" || exit 1\nexec ./bun ${entry} "$@"\n`;
    const launcherPath = path.join(staging, isWindows ? `${name_}.cmd` : name_);
    writeFileSync(launcherPath, launcher);
    if (!isWindows) chmodSync(launcherPath, 0o755);
  }

  for (const [from, to] of [...ARCHIVE_FILES, ...RUNTIME_FILES]) {
    mkdirSync(path.join(staging, path.dirname(to)), { recursive: true });
    copyIfExists(path.join(root, from), path.join(staging, to), missing);
  }

  const closure = collectSidecarClosure(path.join(root, 'packages/server'), SIDECAR_PACKAGES);
  for (const pkg of closure.packages) {
    copyIfExists(closure.resolved[pkg] as string, path.join(staging, 'node_modules', pkg), missing);
  }
  console.log(`package-server: sidecars copied: ${closure.packages.join(', ')}`);
  const allMissing = [...missing, ...closure.missingRequired, ...missingArchivePaths(staging)];
  if (allMissing.length > 0) {
    rmSync(staging, { recursive: true, force: true });
    assertArchiveComplete(allMissing);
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
