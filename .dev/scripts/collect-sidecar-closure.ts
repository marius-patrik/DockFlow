import { existsSync, readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { SERVER_EXTERNAL_PACKAGES, type SidecarClosure } from './package-server';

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

