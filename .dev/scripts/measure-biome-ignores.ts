import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { BIOME_IGNORE_ALLOWLIST } from './biome-ignore-allowlist';
import { judgeBiomeIgnores } from './judge-biome-ignores';
import { parseBiomeIgnores } from './parse-biome-ignores';
import { toPosixPath } from './posix-path';
import { type BiomeIgnoreVerdict, root } from './ratchets';

export function measureBiomeIgnores(): BiomeIgnoreVerdict {
  const files = globSync('packages/client/src/**/*.{ts,tsx,css}', { cwd: root })
    .map(toPosixPath)
    .filter((f) => !f.includes('components/hairline/') && !f.includes('components/react-bits/'));
  const found = files.flatMap((f) =>
    parseBiomeIgnores(f, readFileSync(path.join(root, f), 'utf8')),
  );
  return judgeBiomeIgnores(found, BIOME_IGNORE_ALLOWLIST);
}
