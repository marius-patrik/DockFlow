import { VOLATILE_ATTRIBUTES } from './verification';

/**
 * Canonicalise an OOXML part for semantic comparison: drop the XML
 * declaration and volatile revision attributes, sort attributes,
 * collapse inter-tag whitespace, normalise self-closing tags.
 */
export function canonicalizeXml(xml: string): string {
  const withoutDeclaration = xml.replace(/^\s*<\?xml[^>]*\?>\s*/, '');
  const tags = withoutDeclaration.replace(/<([^!?][^>]*)>/g, (_match, inner: string) => {
    const selfClosing = /\/\s*$/.test(inner);
    const body = inner.replace(/\/\s*$/, '').trim();
    const nameMatch = body.match(/^(\/?[^\s/>]+)/);
    if (!nameMatch) return `<${inner}>`;
    const name = nameMatch[1]!;
    if (name.startsWith('/')) return `<${name}>`;
    const attrSource = body.slice(name.length);
    const attrs: Array<[string, string]> = [];
    for (const attr of attrSource.matchAll(/([^\s=]+)="([^"]*)"/g)) {
      if (!VOLATILE_ATTRIBUTES.test(attr[1] ?? '')) attrs.push([attr[1] ?? '', attr[2] ?? '']);
    }
    attrs.sort((a, b) => a[0].localeCompare(b[0]));
    const rendered = attrs.map(([key, value]) => ` ${key}="${value}"`).join('');
    return selfClosing ? `<${name}${rendered}/>` : `<${name}${rendered}>`;
  });
  return tags.replace(/>\s+</g, '><').trim();
}
