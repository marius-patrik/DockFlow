import path from 'node:path';

/** Repo the integrator lands in (temp repos in tests override). */
export function landingRoot(): string {
  return process.env.DOCKFLOW_LAND_ROOT ?? path.resolve(import.meta.dir, '../..');
}
