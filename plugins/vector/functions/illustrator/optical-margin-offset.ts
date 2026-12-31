/** Optical margin: hanging offset for leading/trailing punctuation. */
export function opticalMarginOffset(
  line: string,
  fontSize: number,
): { left: number; right: number } {
  const hang = (ch: string) =>
    '.,;:!?'.includes(ch)
      ? fontSize * 0.08
      : '“‘(['.includes(ch)
        ? fontSize * 0.06
        : '”’)]-–—'.includes(ch)
          ? fontSize * 0.05
          : 0;
  return { left: hang(line[0] ?? ''), right: hang(line[line.length - 1] ?? '') };
}
