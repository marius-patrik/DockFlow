import { describe, expect, test } from 'bun:test';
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
  METADATA_CASES,
  metadataSummary,
  normaliseFileInfo,
  parseExifTiff,
  parseXmpPacket,
  pngCrc32,
  policyKeptFields,
  provenanceManifest,
  searchMetadataCases,
  stripJpegMetadata,
  stripPngMetadata,
  verifyProvenanceManifest,
} from '@dockflow/plugin-image/functions/image-metadata';

const info = normaliseFileInfo({
  title: 'Žluťoučký & <kůň>',
  author: 'Alex',
  keywords: ['Praha', 'praha', 'kůň'],
  copyrightStatus: 'copyrighted',
  copyrightNotice: '© 2026',
  contactEmail: 'user@example.eu',
  rating: 9,
  cameraMake: 'Canon',
  cameraModel: 'EOS R5',
  exposureTimeSec: 0.008,
  fNumber: 2.8,
  iso: 400,
  gpsLatitude: -33.8568,
  gpsLongitude: 151.2153,
  createdAt: '2026-12-27T10:00:00.000Z',
});

describe('image metadata catalogue', () => {
  test('12 cases, diacritics-folded search', () => {
    expect(METADATA_CASES.length).toBe(12);
    expect(metadataSummary()).toEqual({ cases: 12, handled: 11, partial: 1 });
    expect(searchMetadataCases('gps').some((item) => item.id === 'exif-gps')).toBe(true);
    expect(searchMetadataCases('').length).toBe(12);
  });
  test('normalisation clamps rating, dedupes keywords, refuses bad GPS', () => {
    expect(info.rating).toBe(5);
    expect(info.keywords).toEqual(['Praha', 'kůň']);
    expect(normaliseFileInfo({ keywords: [], gpsLatitude: 91 }).gpsLatitude).toBeUndefined();
    expect(normaliseFileInfo({ keywords: [], gpsLongitude: -181 }).gpsLongitude).toBeUndefined();
  });
});

describe('XMP', () => {
  test('round-trip with diacritics and entities', () => {
    const parsed = parseXmpPacket(buildXmpPacket(info));
    expect(parsed.title).toBe(info.title);
    expect(parsed.author).toBe('Alex');
    expect(parsed.keywords).toEqual(['Praha', 'kůň']);
    expect(parsed.copyrightStatus).toBe('copyrighted');
    expect(parsed.contactEmail).toBe('user@example.eu');
  });
  test('attribute-form packets parse', () => {
    const parsed = parseXmpPacket(
      '<rdf:Description photoshop:Headline="Attr &amp; headline" xmp:Rating="3"/>',
    );
    expect(parsed.headline).toBe('Attr & headline');
    expect(parsed.rating).toBe(3);
  });
});

describe('EXIF + IPTC', () => {
  test('EXIF camera + GPS round-trip', () => {
    const parsed = parseExifTiff(buildExifTiff(info));
    expect(parsed.cameraMake).toBe('Canon');
    expect(parsed.iso).toBe(400);
    expect(parsed.gpsLatitude!).toBeCloseTo(-33.8568, 4);
    expect(parsed.gpsLongitude!).toBeCloseTo(151.2153, 4);
    expect(parsed.createdAt).toBe('2026-12-27T10:00:00.000Z');
  });
  test('junk TIFF parses to empty record', () => {
    expect(parseExifTiff(new Uint8Array([1, 2, 3])).title).toBeUndefined();
  });
  test('IPTC round-trip', () => {
    const parsed = decodeIptc(encodeIptc(info));
    expect(parsed.title).toBe(info.title);
    expect(parsed.keywords).toEqual(['Praha', 'kůň']);
  });
});

describe('containers', () => {
  // Minimal JPEG: SOI, APP0, SOS + scan bytes, EOI.
  const jpeg = new Uint8Array([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x4a, 0x46, 0xff, 0xda, 0x00, 0x08, 1, 1, 0, 0, 0x3f, 0,
    0x11, 0x22, 0xff, 0xd9,
  ]);
  test('JPEG embed/extract/strip preserves scan data', () => {
    const embedded = embedJpegMetadata(jpeg, info);
    expect(extractJpegMetadata(embedded)?.title).toBe(info.title);
    const stripped = stripJpegMetadata(embedded);
    expect(extractJpegMetadata(stripped)).toBeNull();
    expect([...stripped]).toEqual([...jpeg]);
  });
  test('PNG embed/extract/strip + CRC', () => {
    expect(pngCrc32(new TextEncoder().encode('IEND'))).toBe(0xae426082);
    const ihdrData = new Uint8Array(13);
    const chunk = (type: string, data: Uint8Array) => {
      const out = new Uint8Array(12 + data.length);
      new DataView(out.buffer).setUint32(0, data.length);
      out.set(new TextEncoder().encode(type), 4);
      out.set(data, 8);
      new DataView(out.buffer).setUint32(
        8 + data.length,
        pngCrc32(out.subarray(4, 8 + data.length)),
      );
      return out;
    };
    const png = new Uint8Array([
      137,
      80,
      78,
      71,
      13,
      10,
      26,
      10,
      ...chunk('IHDR', ihdrData),
      ...chunk('IEND', new Uint8Array(0)),
    ]);
    const embedded = embedPngMetadata(png, info);
    expect(extractPngMetadata(embedded)?.title).toBe(info.title);
    expect([...stripPngMetadata(embedded)]).toEqual([...png]);
  });
});

describe('policy, template, provenance', () => {
  test('export policies keep the right field sets', () => {
    expect(policyKeptFields(info, 'none')).toEqual([]);
    expect(applyMetadataPolicy(info, 'copyright').contactEmail).toBeUndefined();
    expect(applyMetadataPolicy(info, 'contact').contactEmail).toBe('user@example.eu');
    expect(applyMetadataPolicy(info, 'all').gpsLatitude).toBeCloseTo(-33.8568);
    expect(applyMetadataPolicy(info, 'contact').gpsLatitude).toBeUndefined();
  });
  test('templates merge without erasing', () => {
    const merged = applyMetadataTemplate(info, { credit: 'Agency', keywords: ['Bratislava'] });
    expect(merged.title).toBe(info.title);
    expect(merged.keywords).toEqual(['Praha', 'kůň', 'Bratislava']);
  });
  test('provenance chain verifies and detects tamper', () => {
    const manifest = provenanceManifest(info, [{ at: '2026-12-27T10:00:00Z', action: 'open' }]);
    expect(verifyProvenanceManifest(manifest)).toBe(true);
    const tampered = {
      ...manifest,
      assertions: manifest.assertions.map((a, i) => (i === 0 ? { ...a, value: 'X' } : a)),
    };
    expect(verifyProvenanceManifest(tampered)).toBe(false);
    expect(
      editLogLines(
        [
          { at: '2026-12-27T10:00:00Z', action: 'a' },
          { at: '2026-12-27T11:00:00Z', action: 'b' },
        ],
        'session',
      ),
    ).toEqual(['2026-12-27 session: 2 edits']);
  });
});
