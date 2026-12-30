import { unescapeXml } from './unescape-xml';

export function attr(tag: string, name: string): string | undefined {
  const match = new RegExp(`\\b${name}="([^"]*)"`).exec(tag);
  return match ? unescapeXml(match[1] as string) : undefined;
}
