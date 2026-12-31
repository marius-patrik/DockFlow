import { execFileSync } from 'node:child_process';
import { root } from './app-version';

export function readCommitCount(cwd: string = root): number | null {
  const override = Number(process.env.DOCKFLOW_COMMIT_COUNT);
  if (Number.isFinite(override) && override > 0) return Math.floor(override);
  try {
    const count = Number(
      execFileSync('git', ['rev-list', '--count', 'HEAD'], {
        cwd,
        encoding: 'utf8',
        timeout: 10000,
      }).trim(),
    );
    return Number.isFinite(count) && count > 0 ? count : null;
  } catch {
    return null;
  }
}
