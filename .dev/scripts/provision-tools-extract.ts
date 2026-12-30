import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

export function extract(archive: string, staging: string): void {
  mkdirSync(staging, { recursive: true });
  // Windows bsdtar reads zip + zstd; GNU tar reads the MSYS2 zstd
  // packages; unzip covers zip where tar cannot.
  const tar = spawnSync('tar', ['-xf', archive, '-C', staging], { encoding: 'utf8' });
  if (tar.status === 0) return;
  const unzip = spawnSync('unzip', ['-o', '-q', archive, '-d', staging], { encoding: 'utf8' });
  if (unzip.status === 0) return;
  throw new Error(`could not extract ${path.basename(archive)}: ${tar.stderr || unzip.stderr}`);
}
