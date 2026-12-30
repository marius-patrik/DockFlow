export function parseAttributes(line: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const body = line.slice(line.indexOf(':') + 1);
  const pattern = /([A-Z0-9-]+)=("[^"]*"|[^,]*)/g;
  for (const match of body.matchAll(pattern)) {
    attrs[match[1] as string] = (match[2] as string).replace(/^"|"$/g, '');
  }
  return attrs;
}
