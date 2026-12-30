/**
 * Parse ICY metadata from a stream prefix: audio bytes up to `metaint`,
 * then one length byte (×16) and a `StreamTitle='…';` block. Returns the
 * title, or null when the prefix carries no (complete) metadata block.
 */
export function parseIcyStreamTitle(prefix: Uint8Array, metaint: number): string | null {
  if (!Number.isFinite(metaint) || metaint <= 0 || prefix.length <= metaint) return null;
  const length = (prefix[metaint] as number) * 16;
  if (length === 0 || prefix.length < metaint + 1 + length) return null;
  const block = new TextDecoder('utf-8', { fatal: false }).decode(
    prefix.subarray(metaint + 1, metaint + 1 + length),
  );
  const match = /StreamTitle='([^']*)'/.exec(block);
  const title = match?.[1]?.trim();
  return title ? title.slice(0, 300) : null;
}
