import { tmpdir } from 'node:os';
import path from 'node:path';
import { GEOMETRY_PROFILE_IDS, type GeometryArgs } from './geometry-probe-headless';

export function parseGeometryArgs(argv: string[]): GeometryArgs {
  const profiles: string[] = [];
  let url: string | undefined;
  let screenshotDir = path.join(tmpdir(), 'dockflow-geometry-profiles');
  let signedIn = true;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? '';
    if (arg === '--profile') profiles.push(...(argv[++i] ?? '').split(',').filter(Boolean));
    else if (arg === '--screenshot-dir') screenshotDir = argv[++i] ?? screenshotDir;
    else if (arg === '--no-signed-in') signedIn = false;
    else if (!arg.startsWith('--')) url = arg;
    else throw new Error(`geometry-probe: unknown argument ${arg}`);
  }
  const unknown = profiles.filter(
    (id) => !(GEOMETRY_PROFILE_IDS as readonly string[]).includes(id),
  );
  if (unknown.length)
    throw new Error(
      `geometry-probe: unknown profile ${unknown.join(', ')}; known: ${GEOMETRY_PROFILE_IDS.join(', ')}`,
    );
  return {
    url: url ?? process.env.DOCKFLOW_URL ?? 'http://127.0.0.1:5173/',
    profiles: profiles.length ? profiles : [...GEOMETRY_PROFILE_IDS],
    screenshotDir,
    signedIn,
  };
}
