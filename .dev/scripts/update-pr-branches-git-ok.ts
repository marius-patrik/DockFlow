import { execFileSync } from 'node:child_process';

export function gitOk(...argv: string[]): boolean {
  try {
    execFileSync('git', argv, { stdio: 'pipe' });
    return true;
  } catch {
    return false;
  }
}
