/** Word-boundary offset in plain text (rebound Ctrl+arrows dispatch). */
export function wordBoundaryOffset(text: string, offset: number, direction: 1 | -1): number {
  const isWord = (char: string) => /[\p{L}\p{N}_]/u.test(char);
  let index = Math.min(Math.max(offset, 0), text.length);
  if (direction === 1) {
    while (index < text.length && !isWord(text[index] ?? '')) index += 1;
    while (index < text.length && isWord(text[index] ?? '')) index += 1;
  } else {
    while (index > 0 && !isWord(text[index - 1] ?? '')) index -= 1;
    while (index > 0 && isWord(text[index - 1] ?? '')) index -= 1;
  }
  return index;
}
