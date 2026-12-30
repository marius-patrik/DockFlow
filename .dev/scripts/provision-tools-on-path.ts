import { existsSync } from 'node:fs';
import path from 'node:path';

export function onPath(name: string, env: Record<string, string | undefined>): string | null {
  const dirs = (env.PATH ?? '').split(path.delimiter).filter(Boolean);
  for (const dir of dirs) {
    const candidate = path.join(dir, name);
    if (existsSync(candidate)) return candidate;
  }
  return null;
}
