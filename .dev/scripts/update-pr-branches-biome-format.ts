import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

export function biomeFormat(files: string[]): string[] {
  const failed: string[] = [];
  const local = 'node_modules/.bin/biome';
  for (const file of files) {
    try {
      if (existsSync(local)) execFileSync(local, ['format', '--write', file], { stdio: 'pipe' });
      else
        execFileSync('bun', ['x', '@biomejs/biome', 'format', '--write', file], { stdio: 'pipe' });
    } catch {
      failed.push(file);
    }
  }
  return failed;
}
