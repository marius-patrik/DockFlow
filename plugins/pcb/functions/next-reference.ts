import type { Board } from './board';

/** Next free reference for a prefix: R7 -> R8 (skipping taken numbers), LED -> LED1. */
export function nextReference(board: Board, reference: string, taken = new Set<string>()): string {
  const match = /^(.*?)(\d+)$/.exec(reference);
  const prefix = match ? (match[1] as string) : reference;
  let index = match ? Number(match[2]) + 1 : 1;
  const used = new Set([...board.footprints.map((fp) => fp.reference), ...taken]);
  while (used.has(`${prefix}${index}`)) index++;
  return `${prefix}${index}`;
}
