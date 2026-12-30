import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { SERVER_EXTERNAL_PACKAGES, type SidecarClosure } from './package-server';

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
