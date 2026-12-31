import { stripCredentials } from './strip-credentials';

/** Stable key for per-file/per-stream state; credentials never included. */
export function stateKeyFor(source: string): string {
  const clean = stripCredentials(source.trim());
  let hash = 0x811c9dc5;
  for (let i = 0; i < clean.length; i++) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `v${hash.toString(16).padStart(8, '0')}`;
}
