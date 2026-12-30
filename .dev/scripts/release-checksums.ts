/**
 * Write SHA256SUMS for a directory of release assets
 * (.agents/notes/requirements/release-assets.md). Usage:
 *   bun .dev/scripts/release-checksums.ts <assets-dir>
 * Lines are `<sha256>  <name>`, sorted by name, so the file verifies
 * with `sha256sum -c SHA256SUMS` / `shasum -a 256 -c SHA256SUMS`.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export function formatChecksumLine(sha256: string, name: string): string {
  return `${sha256}  ${name}`;
}

export function sha256OfFile(file: string): string {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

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
