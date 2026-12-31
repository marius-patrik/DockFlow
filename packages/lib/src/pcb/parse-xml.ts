import type { XmlNode } from '@dockflow/lib/pcb/eagle-import';

const decodeEntities = (value: string) =>
  value
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replaceAll('&amp;', '&');

export function parseXml(text: string): XmlNode {
  const root: XmlNode = { tag: '#root', attrs: {}, children: [], text: '' };
  const stack = [root];
  const token =
    /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<![^>]*>|<\/\s*([\w:.-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  for (const match of text.matchAll(token)) {
    const [, cdata, closeTag, openTag, attrText, selfClose, textRun] = match;
    const parent = stack[stack.length - 1] as XmlNode;
    if (cdata !== undefined) parent.text += cdata;
    else if (closeTag) {
      if (stack.length > 1) stack.pop();
    } else if (openTag) {
      const attrs: Record<string, string> = {};
      for (const attr of (attrText ?? '').matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
        attrs[attr[1] as string] = decodeEntities(attr[2] ?? attr[3] ?? '');
      }
      const node: XmlNode = { tag: openTag, attrs, children: [], text: '' };
      parent.children.push(node);
      if (!selfClose) stack.push(node);
    } else if (textRun !== undefined) parent.text += decodeEntities(textRun);
  }
  const first = root.children[0];
  if (!first) throw new Error('No XML root element found');
  return first;
}
