import type { VectorDocument } from '../model';

/** Read Document Info back out of an XMP packet (round-trip partner). */
export function parseXmp(xmp: string): Partial<VectorDocument['metadata']> {
  const pick = (pattern: RegExp) => xmp.match(pattern)?.[1]?.trim() ?? '';
  const unesc = (value: string) =>
    value
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&');
  const subject = xmp.match(/<dc:subject>([\s\S]*?)<\/dc:subject>/)?.[1] ?? '';
  return {
    title: unesc(pick(/<dc:title>[\s\S]*?<rdf:li[^>]*>([^<]*)<\/rdf:li>/)),
    author: unesc(pick(/<dc:creator>[\s\S]*?<rdf:li>([^<]*)<\/rdf:li>/)),
    description: unesc(pick(/<dc:description>[\s\S]*?<rdf:li[^>]*>([^<]*)<\/rdf:li>/)),
    keywords: [...subject.matchAll(/<rdf:li>([^<]*)<\/rdf:li>/g)].map((m) => unesc(m[1] ?? '')),
    copyrightNotice: unesc(pick(/<dc:rights>[\s\S]*?<rdf:li[^>]*>([^<]*)<\/rdf:li>/)),
    copyrightUrl: unesc(pick(/<xmpRights:WebStatement>([^<]*)<\/xmpRights:WebStatement>/)),
    copyrightStatus: /<xmpRights:Marked>True<\/xmpRights:Marked>/.test(xmp)
      ? 'copyrighted'
      : 'unknown',
  };
}
