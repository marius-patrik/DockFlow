/** ISRCs compare without punctuation/case: `cz-a01-23-00001` = `CZA012300001`. */
export function normalizeIsrc(isrc: string | null | undefined): string {
  return (isrc ?? '').replace(/[^a-z0-9]/gi, '').toUpperCase();
}
