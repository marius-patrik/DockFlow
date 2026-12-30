import { decodeXmlEntities } from './video-network-decode-xml-entities';

export function xmlText(block: string, tag: string): string | null {
  const match = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`).exec(block);
  return match ? decodeXmlEntities(match[1] as string) : null;
}
