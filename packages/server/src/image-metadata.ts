/**
 * Image slice 28 (§43): server metadata engine — File Info report
 * from a real document, policy-filtered JPEG/PNG export with embedded
 * metadata, metadata sniffing, deterministic verification probes.
 * Pure rules live in plugins/image/functions/image-metadata.ts.
 */

import {
  applyMetadataPolicy,
  applyMetadataTemplate,
  buildExifTiff,
  buildXmpPacket,
  decodeIptc,
  editLogLines,
  embedJpegMetadata,
  embedPngMetadata,
  encodeIptc,
  extractJpegMetadata,
  extractPngMetadata,
  type FileInfo,
  METADATA_CASES,
  type MetadataPolicy,
  normaliseFileInfo,
  parseExifTiff,
  parseXmpPacket,
  policyKeptFields,
  provenanceManifest,
  stripJpegMetadata,
  stripPngMetadata,
  verifyProvenanceManifest,
} from '@dockflow/plugin-image/functions/image-metadata';
import sharp from 'sharp';
import { compositeRaw, type ImageDocument } from './image-core';

/** File Info record derived from the document's stored metadata. */
export function documentFileInfo(doc: ImageDocument): FileInfo {
  return normaliseFileInfo({
    title: doc.metadata?.title ?? doc.name,
    author: doc.metadata?.author,
    description: doc.metadata?.description ?? doc.altText ?? undefined,
    keywords: doc.metadata?.keywords ?? [],
    copyrightNotice: doc.metadata?.copyright,
    copyrightStatus: doc.metadata?.copyright ? 'copyrighted' : 'unknown',
    modifiedAt: doc.updatedAt,
    software: 'Dockflow',
  });
}

export function metadataReport(doc: ImageDocument) {
  const info = documentFileInfo(doc);
  const xmp = buildXmpPacket(info);
  const editLog = doc.editLog ?? [];
  return {
    info,
    width: doc.width,
    height: doc.height,
    layers: doc.layers.length,
    xmp,
    xmpBytes: new TextEncoder().encode(xmp).length,
    exifBytes: buildExifTiff(info).length,
    iptcBytes: encodeIptc(info).length,
    policies: (['none', 'copyright', 'contact', 'all'] as MetadataPolicy[]).map((policy) => ({
      policy,
      keptFields: policyKeptFields(info, policy),
    })),
    editLog: {
      entries: editLog.length,
      session: editLogLines(editLog, 'session'),
      detailed: editLogLines(editLog, 'detailed').slice(-20),
    },
    provenance: provenanceManifest(info, editLog),
  };
}

/** Real composite export with policy-filtered metadata embedded. */
export async function exportWithMetadata(
  doc: ImageDocument,
  format: 'jpeg' | 'png',
  policy: MetadataPolicy,
) {
  const info = applyMetadataPolicy(documentFileInfo(doc), policy);
  const raw = await compositeRaw(doc);
  const pipeline = sharp(raw.data, {
    raw: { width: raw.width, height: raw.height, channels: 4 },
  });
  const encoded =
    format === 'jpeg'
      ? await pipeline.flatten({ background: '#ffffff' }).jpeg({ quality: 92 }).toBuffer()
      : await pipeline.png().toBuffer();
  const bytes = new Uint8Array(encoded);
  const embedded =
    policy === 'none'
      ? format === 'jpeg'
        ? stripJpegMetadata(bytes)
        : stripPngMetadata(bytes)
      : format === 'jpeg'
        ? embedJpegMetadata(bytes, info)
        : embedPngMetadata(bytes, info);
  const reparsed = format === 'jpeg' ? extractJpegMetadata(embedded) : extractPngMetadata(embedded);
  return {
    format,
    policy,
    bytes: embedded.length,
    keptFields: policyKeptFields(documentFileInfo(doc), policy),
    embeddedTitle: reparsed?.title ?? null,
    base64: Buffer.from(embedded).toString('base64'),
  };
}

/** Sniff JPEG / PNG / XMP sidecar bytes and return the record inside. */
export function parseMetadataFile(base64: string) {
  const bytes = new Uint8Array(Buffer.from(base64, 'base64'));
  if (bytes[0] === 0xff && bytes[1] === 0xd8)
    return { container: 'jpeg' as const, info: extractJpegMetadata(bytes) };
  if (bytes[0] === 137 && bytes[1] === 80)
    return { container: 'png' as const, info: extractPngMetadata(bytes) };
  const text = new TextDecoder().decode(bytes);
  if (text.includes('<x:xmpmeta') || text.includes('rdf:RDF'))
    return { container: 'xmp' as const, info: parseXmpPacket(text) };
  return { container: 'unknown' as const, info: null };
}

const FIXTURE: FileInfo = normaliseFileInfo({
  title: 'Žluťoučký & <kůň>',
  author: 'Alex Example',
  description: 'Test & popis',
  headline: 'Headline',
  credit: 'Dockflow',
  keywords: ['Praha', 'praha', 'kůň'],
  copyrightStatus: 'copyrighted',
  copyrightNotice: '© 2026 Alex Example',
  copyrightUrl: 'https://example.com/rights',
  contactEmail: 'user@example.com',
  contactCity: 'Example City',
  rating: 4,
  label: 'Select',
  createdAt: '2026-12-27T10:00:00.000Z',
  cameraMake: 'Canon',
  cameraModel: 'EOS R5',
  lensModel: 'RF 50mm',
  exposureTimeSec: 0.008,
  fNumber: 2.8,
  iso: 400,
  focalLengthMm: 50,
  gpsLatitude: -33.8568,
  gpsLongitude: 151.2153,
  gpsAltitudeM: -5,
  software: 'Dockflow',
});

interface Probe {
  id: string;
  title: string;
  pass: boolean;
  evidence: string;
}

export async function verifyMetadata(): Promise<{
  passed: number;
  total: number;
  results: Probe[];
}> {
  const results: Probe[] = [];
  const add = (id: string, pass: boolean, evidence: string) =>
    results.push({ id, title: id, pass, evidence });

  const xmp = parseXmpPacket(buildXmpPacket(FIXTURE));
  add(
    'xmp-basic',
    xmp.title === FIXTURE.title &&
      xmp.author === 'Alex Example' &&
      xmp.keywords.join(',') === 'Praha,kůň' &&
      xmp.description === 'Test & popis',
    `title/author/keywords round-trip, dedupe folded (${xmp.keywords.join(', ')})`,
  );
  add(
    'xmp-rights-contact',
    xmp.copyrightStatus === 'copyrighted' &&
      xmp.copyrightUrl === FIXTURE.copyrightUrl &&
      xmp.contactEmail === 'user@example.com' &&
      xmp.contactCity === 'Example City',
    'xmpRights marked + web statement, Iptc4xmpCore contact',
  );
  add(
    'xmp-advanced-raw',
    xmp.headline === 'Headline' &&
      xmp.rating === 4 &&
      xmp.label === 'Select' &&
      buildXmpPacket(FIXTURE).includes('<?xpacket'),
    'photoshop headline, rating/label, xpacket sidecar identical',
  );

  const exif = parseExifTiff(buildExifTiff(FIXTURE));
  add(
    'exif-camera',
    exif.cameraMake === 'Canon' &&
      exif.cameraModel === 'EOS R5' &&
      exif.lensModel === 'RF 50mm' &&
      Math.abs((exif.exposureTimeSec ?? 0) - 0.008) < 1e-6 &&
      exif.iso === 400 &&
      exif.focalLengthMm === 50,
    `make/model/lens, 1/125s f/${exif.fNumber} ISO ${exif.iso} ${exif.focalLengthMm}mm`,
  );
  add(
    'exif-gps',
    Math.abs((exif.gpsLatitude ?? 0) + 33.8568) < 1e-4 &&
      Math.abs((exif.gpsLongitude ?? 0) - 151.2153) < 1e-4 &&
      exif.gpsAltitudeM === -5 &&
      normaliseFileInfo({ keywords: [], gpsLatitude: 91 }).gpsLatitude === undefined,
    `Sydney ${exif.gpsLatitude?.toFixed(4)}, ${exif.gpsLongitude?.toFixed(4)}, alt ${exif.gpsAltitudeM}m; 91° refused`,
  );

  const iptc = decodeIptc(encodeIptc(FIXTURE));
  add(
    'iptc-iim',
    iptc.title === FIXTURE.title &&
      iptc.author === 'Alex Example' &&
      iptc.keywords.join(',') === 'Praha,kůň' &&
      iptc.headline === 'Headline' &&
      iptc.copyrightNotice === FIXTURE.copyrightNotice,
    'record 2 datasets + UTF-8 marker round-trip',
  );

  const jpeg = new Uint8Array(
    await sharp({
      create: { width: 16, height: 16, channels: 3, background: { r: 200, g: 40, b: 40 } },
    })
      .jpeg()
      .toBuffer(),
  );
  const jpegEmbedded = embedJpegMetadata(jpeg, FIXTURE);
  const jpegAgain = embedJpegMetadata(jpegEmbedded, { ...FIXTURE, title: 'Second' });
  const jpegInfo = extractJpegMetadata(jpegAgain);
  add(
    'jpeg-embed',
    jpegInfo?.title === 'Second' &&
      jpegInfo.keywords.length === 2 &&
      jpegAgain.length < jpegEmbedded.length + 64,
    `APP1 XMP+EXIF embedded, re-embed replaces (${jpeg.length}→${jpegEmbedded.length} bytes)`,
  );

  const png = new Uint8Array(
    await sharp({
      create: {
        width: 16,
        height: 16,
        channels: 4,
        background: { r: 40, g: 200, b: 40, alpha: 1 },
      },
    })
      .png()
      .toBuffer(),
  );
  const pngEmbedded = embedPngMetadata(png, FIXTURE);
  const pngInfo = extractPngMetadata(pngEmbedded);
  const pngDecodes = await sharp(Buffer.from(pngEmbedded)).metadata();
  add(
    'png-embed',
    pngInfo?.title === FIXTURE.title && pngDecodes.width === 16,
    `iTXt XMP + tEXt Keywords, sharp still decodes (${png.length}→${pngEmbedded.length} bytes)`,
  );

  add(
    'metadata-strip',
    extractJpegMetadata(stripJpegMetadata(jpegEmbedded)) === null &&
      extractPngMetadata(stripPngMetadata(pngEmbedded)) === null,
    'strip removes APP1/APP13 + text/eXIf, re-parse finds nothing',
  );

  const none = applyMetadataPolicy(FIXTURE, 'none');
  const copyright = applyMetadataPolicy(FIXTURE, 'copyright');
  const contact = applyMetadataPolicy(FIXTURE, 'contact');
  add(
    'export-policy',
    none.title === undefined &&
      none.gpsLatitude === undefined &&
      copyright.copyrightNotice === FIXTURE.copyrightNotice &&
      copyright.contactEmail === undefined &&
      contact.contactEmail === 'user@example.com' &&
      contact.title === undefined,
    `none keeps ${policyKeptFields(FIXTURE, 'none').length} fields, copyright ${policyKeptFields(FIXTURE, 'copyright').length}, contact ${policyKeptFields(FIXTURE, 'contact').length}, all ${policyKeptFields(FIXTURE, 'all').length}`,
  );

  const templated = applyMetadataTemplate(FIXTURE, {
    credit: 'Agency',
    keywords: ['Example City', 'praha'],
  });
  const replaced = applyMetadataTemplate(FIXTURE, { keywords: ['Only'] }, 'replace');
  add(
    'metadata-template',
    templated.credit === 'Agency' &&
      templated.title === FIXTURE.title &&
      templated.keywords.join(',') === 'Praha,kůň,Example City' &&
      replaced.keywords.join(',') === 'Only',
    'template wins where set, keywords append deduped / replace',
  );

  const log = [
    { at: '2026-12-27T10:00:00.000Z', action: 'open' },
    { at: '2026-12-27T10:05:00.000Z', action: 'adjust' },
    { at: '2026-12-28T09:00:00.000Z', action: 'export' },
  ];
  const manifest = provenanceManifest(FIXTURE, log);
  const tampered = {
    ...manifest,
    assertions: manifest.assertions.map((assertion, index) =>
      index === 1 ? { ...assertion, value: 'Mallory' } : assertion,
    ),
  };
  add(
    'provenance-manifest',
    verifyProvenanceManifest(manifest) &&
      !verifyProvenanceManifest(tampered) &&
      editLogLines(log, 'session').length === 2 &&
      editLogLines(log, 'detailed').length === 3,
    `chain ${manifest.chainHash} verifies, tamper breaks it, session log coalesces`,
  );

  const titles = new Map(METADATA_CASES.map((item) => [item.id, item.title]));
  return {
    passed: results.filter((result) => result.pass).length,
    total: results.length,
    results: results.map((result) => ({ ...result, title: titles.get(result.id) ?? result.id })),
  };
}

export async function metadataProbe(id: string) {
  const found = METADATA_CASES.find((item) => item.id === id);
  if (!found) throw new Error(`Unknown metadata case: ${id}`);
  const verified = await verifyMetadata();
  return verified.results.find((result) => result.id === id)!;
}
