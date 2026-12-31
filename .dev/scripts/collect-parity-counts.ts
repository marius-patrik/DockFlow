import type { ParityCount } from './parity-count';
import { loadRequirements } from './requirements-rows';

export function collectParityCounts(root: string): ParityCount[] {
  return loadRequirements(root)
    .filter((f) => f.file !== '.agents/requirements/README.md')
    .map((f) => {
      const done = f.rows.filter((r) => r.kind === 'checkbox' && r.state === 'done').length;
      const open = f.rows.filter((r) => r.kind === 'checkbox' && r.state === 'open').length;
      return { file: f.file, done, open, total: done + open };
    });
}
