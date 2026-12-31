/** DWG files start with an AC10xx version stamp (AC1009 R12 … AC1032 R2018). */
export function isDwgBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 6) return false;
  const head = Buffer.from(bytes.subarray(0, 6)).toString('latin1');
  return /^AC10\d\d$/.test(head);
}
