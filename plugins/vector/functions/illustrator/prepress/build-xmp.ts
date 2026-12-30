import type { VectorDocument } from '../model';
import { escXml } from './esc-xml';

/** XMP metadata packet from Document Info (§1/§26). */
export function buildXmp(doc: VectorDocument): string {
  const meta = doc.metadata;
  const keywords = meta.keywords.map((k) => `    <rdf:li>${escXml(k)}</rdf:li>`).join('\n');
  return `<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
 <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
  <rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:xmpRights="http://ns.adobe.com/xap/1.0/rights/" xmlns:pdf="http://ns.adobe.com/pdf/1.3/">
   <dc:title><rdf:Alt><rdf:li xml:lang="x-default">${escXml(meta.title || doc.name)}</rdf:li></rdf:Alt></dc:title>
   <dc:creator><rdf:Seq><rdf:li>${escXml(meta.author)}</rdf:li></rdf:Seq></dc:creator>
   <dc:description><rdf:Alt><rdf:li xml:lang="x-default">${escXml(meta.description)}</rdf:li></rdf:Alt></dc:description>
   <dc:subject><rdf:Bag>
${keywords}
   </rdf:Bag></dc:subject>
   <xmp:CreatorTool>Dockflow Vector</xmp:CreatorTool>
   <xmpRights:Marked>${meta.copyrightStatus === 'copyrighted' ? 'True' : 'False'}</xmpRights:Marked>
   <dc:rights><rdf:Alt><rdf:li xml:lang="x-default">${escXml(meta.copyrightNotice)}</rdf:li></rdf:Alt></dc:rights>
   <xmpRights:WebStatement>${escXml(meta.copyrightUrl)}</xmpRights:WebStatement>
   <pdf:Producer>Dockflow</pdf:Producer>
  </rdf:Description>
 </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;
}
