export function parseAspectRatio(text: string): number | null {
  const match = /^\s*(\d+(?:\.\d+)?)\s*[:/x]\s*(\d+(?:\.\d+)?)\s*$/.exec(text);
  if (match) {
    const ratio = Number(match[1]) / Number(match[2]);
    return ratio > 0.1 && ratio < 10 ? ratio : null;
  }
  const plain = Number(text);
  return Number.isFinite(plain) && plain > 0.1 && plain < 10 ? plain : null;
}
