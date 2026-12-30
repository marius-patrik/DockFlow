/** Stable signature of a run's formatting for Select Similar Formatting. */
export function formattingSignature(
  marks: Array<{ type: string; attrs?: Record<string, unknown> | null }>,
): string {
  return marks
    .map((mark) => {
      const attrs = mark.attrs
        ? Object.entries(mark.attrs)
            .filter(([, value]) => value !== null && value !== undefined)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([key, value]) => `${key}=${JSON.stringify(value)}`)
            .join(',')
        : '';
      return attrs ? `${mark.type}(${attrs})` : mark.type;
    })
    .sort()
    .join('|');
}
