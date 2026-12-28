/** Tab label path disambiguation (VS Code §6): with the short label
 * format, a file tab shows just its basename — unless another open
 * tab shares that basename, in which case parent directories are
 * prepended until the label is unique among open tabs (the shortest
 * distinguishing suffix). Medium/long formats are explicit user
 * choices and pass through unchanged. General shell mechanism —
 * every profile gets it, not VS Code-specific. */
export function disambiguatedTabLabel(
  filePath: string,
  openPaths: readonly string[],
  format: 'short' | 'medium' | 'long',
): string {
  const segments = filePath.split('/').filter(Boolean);
  if (segments.length === 0) return filePath;
  if (format === 'long') return filePath;
  if (format === 'medium') return segments.slice(-2).join('/');

  const others = openPaths.filter((path) => path !== filePath);
  const suffix = (depth: number) => segments.slice(-depth).join('/');
  for (let depth = 1; depth <= segments.length; depth += 1) {
    const label = suffix(depth);
    const collides = others.some((path) => {
      const otherSegments = path.split('/').filter(Boolean);
      return otherSegments.slice(-depth).join('/') === label;
    });
    if (!collides) return label;
  }
  return filePath;
}
