export function extractMentions(body: string): string[] {
  return [
    ...new Set([...body.matchAll(/@([\p{L}\p{N}_.-]+)/gu)].flatMap((m) => (m[1] ? [m[1]] : []))),
  ];
}
