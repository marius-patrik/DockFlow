/** Whether a pixel format carries an alpha channel. */
export function pixFmtHasAlpha(pixFmt: string | null | undefined): boolean {
  if (!pixFmt) return false;
  return /^(yuva|gbrap|rgba|bgra|argb|abgr|ya)/.test(pixFmt.toLowerCase());
}
