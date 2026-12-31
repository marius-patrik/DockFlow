/**
 * Title for a conversation branched from an earlier message: the source
 * title plus a localised branch suffix, capped at the 200-character title
 * limit by trimming the source title, never the suffix. An untitled source
 * branches to the suffix alone so the copy is still recognisable.
 */
export function branchTitle(title: string, suffix: string): string {
  const cleanSuffix = suffix.trim();
  const cleanTitle = title.trim();
  if (!cleanTitle) return cleanSuffix.slice(0, 200);
  if (!cleanSuffix) return cleanTitle.slice(0, 200);
  const room = 200 - cleanSuffix.length - 1;
  return `${cleanTitle.slice(0, Math.max(0, room)).trimEnd()} ${cleanSuffix}`;
}
