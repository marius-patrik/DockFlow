/**
 * Image slice 28 (§43): XMP packet builder + tolerant parser.
 * Namespaces: dc, xmp, xmpRights, photoshop, Iptc4xmpCore, exif.
 */
import { type FileInfo, normaliseFileInfo } from './catalogue';

const esc = (text: string) =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const unesc = (text: string) =>
  text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .trim();

const langAlt = (tag: string, value?: string) =>
  value
    ? `   <${tag}><rdf:Alt><rdf:li xml:lang="x-default">${esc(value)}</rdf:li></rdf:Alt></${tag}>\n`
    : '';

const seq = (tag: string, values: string[]) =>
  values.length
    ? `   <${tag}><rdf:Seq>${values.map((v) => `<rdf:li>${esc(v)}</rdf:li>`).join('')}</rdf:Seq></${tag}>\n`
    : '';

const bag = (tag: string, values: string[]) =>
  values.length
    ? `   <${tag}><rdf:Bag>${values.map((v) => `<rdf:li>${esc(v)}</rdf:li>`).join('')}</rdf:Bag></${tag}>\n`
    : '';

const elem = (tag: string, value?: string | number) =>
  value !== undefined && value !== '' ? `   <${tag}>${esc(String(value))}</${tag}>\n` : '';

/** Build a complete XMP packet (also the .xmp sidecar content). */
export function buildXmpPacket(info: FileInfo): string {
  const record = normaliseFileInfo(info);
  const contact: [string, string | undefined][] = [
    ['Iptc4xmpCore:CiEmailWork', record.contactEmail],
    ['Iptc4xmpCore:CiTelWork', record.contactPhone],
    ['Iptc4xmpCore:CiAdrExtadr', record.contactAddress],
    ['Iptc4xmpCore:CiAdrCity', record.contactCity],
    ['Iptc4xmpCore:CiAdrPcode', record.contactPostalCode],
    ['Iptc4xmpCore:CiAdrCtry', record.contactCountry],
  ];
  const contactXml = contact.some(([, value]) => value)
    ? `   <Iptc4xmpCore:CreatorContactInfo rdf:parseType="Resource">\n${contact
        .filter(([, value]) => value)
        .map(([tag, value]) => `    <${tag}>${esc(value!)}</${tag}>\n`)
        .join('')}   </Iptc4xmpCore:CreatorContactInfo>\n`
    : '';
  return (
    `<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?>\n` +
    `<x:xmpmeta xmlns:x="adobe:ns:meta/">\n` +
    ` <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">\n` +
    `  <rdf:Description rdf:about=""` +
    ` xmlns:dc="http://purl.org/dc/elements/1.1/"` +
    ` xmlns:xmp="http://ns.adobe.com/xap/1.0/"` +
    ` xmlns:xmpRights="http://ns.adobe.com/xap/1.0/rights/"` +
    ` xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/"` +
    ` xmlns:Iptc4xmpCore="http://iptc.org/std/Iptc4xmpCore/1.0/xmlns/"` +
    ` xmlns:tiff="http://ns.adobe.com/tiff/1.0/"` +
    ` xmlns:exif="http://ns.adobe.com/exif/1.0/">\n` +
    langAlt('dc:title', record.title) +
    seq('dc:creator', record.author ? [record.author] : []) +
    langAlt('dc:description', record.description) +
    bag('dc:subject', record.keywords) +
    langAlt('dc:rights', record.copyrightNotice) +
    elem(
      'xmpRights:Marked',
      record.copyrightStatus === 'unknown'
        ? undefined
        : record.copyrightStatus === 'copyrighted'
          ? 'True'
          : 'False',
    ) +
    elem('xmpRights:WebStatement', record.copyrightUrl) +
    elem('photoshop:Headline', record.headline) +
    elem('photoshop:Credit', record.credit) +
    elem('photoshop:Source', record.source) +
    elem('photoshop:Instructions', record.instructions) +
    elem('photoshop:TransmissionReference', record.jobIdentifier) +
    elem('xmp:Rating', record.rating || undefined) +
    elem('xmp:Label', record.label) +
    elem('xmp:CreateDate', record.createdAt) +
    elem('xmp:ModifyDate', record.modifiedAt) +
    elem('xmp:CreatorTool', record.software) +
    elem('tiff:Make', record.cameraMake) +
    elem('tiff:Model', record.cameraModel) +
    elem('exif:LensModel', record.lensModel) +
    elem('exif:ISOSpeedRatings', record.iso) +
    contactXml +
    `  </rdf:Description>\n </rdf:RDF>\n</x:xmpmeta>\n<?xpacket end="w"?>`
  );
}

const tagText = (xml: string, tag: string): string | undefined => {
  const element = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`).exec(xml);
  if (element) {
    const li = /<rdf:li(?:\s[^>]*)?>([\s\S]*?)<\/rdf:li>/.exec(element[1]!);
    return unesc(li ? li[1]! : element[1]!) || undefined;
  }
  const attribute = new RegExp(`${tag}="([^"]*)"`).exec(xml);
  return attribute ? unesc(attribute[1]!) || undefined : undefined;
};

const tagList = (xml: string, tag: string): string[] => {
  const element = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`).exec(xml);
  if (!element) return [];
  return [...element[1]!.matchAll(/<rdf:li(?:\s[^>]*)?>([\s\S]*?)<\/rdf:li>/g)]
    .map((match) => unesc(match[1]!))
    .filter(Boolean);
};

const num = (value?: string) => {
  if (!value) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
};

/** Tolerant XMP parser: element + attribute forms, lang-alt, Seq/Bag. */
export function parseXmpPacket(xml: string): FileInfo {
  const marked = tagText(xml, 'xmpRights:Marked');
  return normaliseFileInfo({
    title: tagText(xml, 'dc:title'),
    author: tagList(xml, 'dc:creator')[0] ?? tagText(xml, 'dc:creator'),
    description: tagText(xml, 'dc:description'),
    keywords: tagList(xml, 'dc:subject'),
    copyrightNotice: tagText(xml, 'dc:rights'),
    copyrightStatus:
      marked === undefined
        ? 'unknown'
        : /true/i.test(marked)
          ? 'copyrighted'
          : 'public-domain',
    copyrightUrl: tagText(xml, 'xmpRights:WebStatement'),
    headline: tagText(xml, 'photoshop:Headline'),
    credit: tagText(xml, 'photoshop:Credit'),
    source: tagText(xml, 'photoshop:Source'),
    instructions: tagText(xml, 'photoshop:Instructions'),
    jobIdentifier: tagText(xml, 'photoshop:TransmissionReference'),
    rating: num(tagText(xml, 'xmp:Rating')) ?? 0,
    label: tagText(xml, 'xmp:Label'),
    createdAt: tagText(xml, 'xmp:CreateDate'),
    modifiedAt: tagText(xml, 'xmp:ModifyDate'),
    software: tagText(xml, 'xmp:CreatorTool'),
    cameraMake: tagText(xml, 'tiff:Make'),
    cameraModel: tagText(xml, 'tiff:Model'),
    lensModel: tagText(xml, 'exif:LensModel'),
    iso: num(tagText(xml, 'exif:ISOSpeedRatings')),
    contactEmail: tagText(xml, 'Iptc4xmpCore:CiEmailWork'),
    contactPhone: tagText(xml, 'Iptc4xmpCore:CiTelWork'),
    contactAddress: tagText(xml, 'Iptc4xmpCore:CiAdrExtadr'),
    contactCity: tagText(xml, 'Iptc4xmpCore:CiAdrCity'),
    contactPostalCode: tagText(xml, 'Iptc4xmpCore:CiAdrPcode'),
    contactCountry: tagText(xml, 'Iptc4xmpCore:CiAdrCtry'),
  });
}
