import { PALETTE } from './diagram-cursor';

/** Stable colour per peer, same in every window. */
export function diagramCursorColor(peerId: string): string {
  let hash = 0;
  for (const char of peerId) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return PALETTE[hash % PALETTE.length] as string;
}
