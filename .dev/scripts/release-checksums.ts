import { readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { formatChecksumLine } from './format-checksum-line';
import { sha256OfFile } from './sha256-of-file';

if (import.meta.main) {
  const dir = process.argv[2];
  if (!dir) {
    console.error('usage: bun .dev/scripts/release-checksums.ts <assets-dir>');
    process.exit(2);
  }
  const names = readdirSync(dir)
    .filter((name) => name !== 'SHA256SUMS' && statSync(path.join(dir, name)).isFile())
    .sort();
  if (names.length === 0) {
    console.error(`release-checksums: no assets in ${dir}`);
    process.exit(1);
  }
  const lines = names.map((name) => formatChecksumLine(sha256OfFile(path.join(dir, name)), name));
  writeFileSync(path.join(dir, 'SHA256SUMS'), `${lines.join('\n')}\n`);
  console.log(`release-checksums: ${names.length} asset(s) -> ${path.join(dir, 'SHA256SUMS')}`);
}
