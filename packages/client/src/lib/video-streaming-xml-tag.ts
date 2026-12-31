import { decodeXml } from './decode-xml';

export const xmlTag = (xml: string, tag: string): string | null => {
  const match = xml.match(
    new RegExp(`<(?:[\\w-]+:)?${tag}[^>]*>([\\s\\S]*?)</(?:[\\w-]+:)?${tag}>`),
  );
  return match ? decodeXml((match[1] ?? '').trim()) : null;
};
