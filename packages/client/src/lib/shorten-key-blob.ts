/** Short display form of a key blob: first/last groups, GitHub-style. */
export function shortenKeyBlob(blob: string): string {
  return blob.length <= 24 ? blob : `${blob.slice(0, 12)}…${blob.slice(-8)}`;
}
