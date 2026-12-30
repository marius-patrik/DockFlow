import { execFileSync } from 'node:child_process';

export function git(...argv: string[]): string {
  return execFileSync('git', argv, { encoding: 'utf8' }).trim();
}
