export function parseReleaseTag(tag: string): number | null {
  const match = /^v([0-9]+)(?:-dev)?$/.exec(tag.trim());
  return match ? Number(match[1]) : null;
}
