import { escapeXml } from './escape-xml';

export function setAttr(element: string, name: string, value: string): string {
  const pattern = new RegExp(`\\b${name}="[^"]*"`);
  if (pattern.test(element)) return element.replace(pattern, `${name}="${escapeXml(value)}"`);
  // Insert before the closing > or /> of the opening tag.
  return element.replace(
    /^<([A-Za-z]+)((?:\s[^>]*?)?)(\/?)>/,
    `<$1$2 ${name}="${escapeXml(value)}"$3>`,
  );
}
