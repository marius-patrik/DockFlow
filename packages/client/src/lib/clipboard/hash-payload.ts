import type { ClipboardKind } from './clipboard-types';

export function hashPayload(
  kind: ClipboardKind,
  text: string,
  html: string,
  image: string,
): string {
  const input = `${kind}\0${text}\0${html}\0${image.slice(0, 4096)}:${image.length}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `${(hash >>> 0).toString(16)}-${input.length}`;
}
