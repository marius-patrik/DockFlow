import { SHA256_RE } from './blob-store';

export function isSha256(value: string): boolean {
  return SHA256_RE.test(value);
}
