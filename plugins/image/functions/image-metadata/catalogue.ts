/**
 * Image slice 28 (§43): metadata & File Info verification — catalogue
 * as data + the normalised File Info record. Pure codecs in sibling
 * modules; server file work in packages/server/src/image-metadata.ts.
 */

export interface MetadataCase {
  id: string;
  group: string;
  title: string;
  detail: string;
  status: 'handled' | 'partial';
  procedure: string;
}

export const METADATA_CASES: MetadataCase[] = [
  {
    id: 'xmp-basic',
    group: 'XMP',
    title: 'File Info basic: title, author, description, keywords',
    detail:
      'dc:title/description lang-alt, dc:creator Seq, dc:subject Bag; diacritics and XML entities round-trip through the packet builder and tolerant parser.',
    status: 'handled',
    procedure: 'metadataProbe',
  },
  {
    id: 'xmp-rights-contact',
    group: 'XMP',
    title: 'Copyright status, notice, URL and contact info',
    detail:
      'xmpRights:Marked/WebStatement, dc:rights, Iptc4xmpCore CreatorContactInfo (email, phone, address, city, postal code, country).',
    status: 'handled',
    procedure: 'metadataProbe',
  },
  {
    id: 'xmp-advanced-raw',
    group: 'XMP',
    title: 'Advanced XMP + raw packet view, sidecar file',
    detail:
      'Full packet with photoshop headline/credit/source/instructions/job identifier, xmp rating/label/dates; .xmp sidecar is the identical packet.',
    status: 'handled',
    procedure: 'metadataReport',
  },
  {
    id: 'exif-camera',
    group: 'EXIF',
    title: 'EXIF camera data: make, model, lens, exposure',
    detail:
      'TIFF IFD0 + ExifIFD built and parsed (both byte orders): make/model/software/dates, exposure time, f-number, ISO, focal length, lens model.',
    status: 'handled',
    procedure: 'metadataProbe',
  },
  {
    id: 'exif-gps',
    group: 'EXIF',
    title: 'GPS position with hemisphere signs',
    detail:
      'GPSIFD latitude/longitude DMS rationals convert to signed decimal degrees; out-of-range coordinates are refused on normalisation.',
    status: 'handled',
    procedure: 'metadataProbe',
  },
  {
    id: 'iptc-iim',
    group: 'IPTC',
    title: 'IPTC IIM datasets',
    detail:
      'Record 2 datasets (name, keywords, date, byline, headline, credit, source, copyright, caption) with the 1:90 UTF-8 marker, encode + decode.',
    status: 'handled',
    procedure: 'metadataProbe',
  },
  {
    id: 'jpeg-embed',
    group: 'Containers',
    title: 'JPEG APP1 XMP + EXIF embed/extract',
    detail:
      'Embedding replaces existing XMP/EXIF APP1 segments and preserves every other segment and the scan data byte-identical.',
    status: 'handled',
    procedure: 'exportWithMetadata',
  },
  {
    id: 'png-embed',
    group: 'Containers',
    title: 'PNG iTXt XMP + tEXt keywords embed/extract',
    detail:
      'XML:com.adobe.xmp iTXt chunk with correct CRC32, Keywords tEXt chunk; extraction reads both back.',
    status: 'handled',
    procedure: 'exportWithMetadata',
  },
  {
    id: 'metadata-strip',
    group: 'Containers',
    title: 'Strip all metadata from JPEG/PNG',
    detail:
      'JPEG APP1/APP13 and PNG text/eXIf chunks removed; image data untouched, re-parse finds no record.',
    status: 'handled',
    procedure: 'metadataProbe',
  },
  {
    id: 'export-policy',
    group: 'Policy',
    title: 'Export metadata policy: none/copyright/contact/all',
    detail:
      'Export As semantics: none strips everything incl. GPS, copyright keeps rights fields, contact adds contact info, all keeps the full record.',
    status: 'handled',
    procedure: 'exportWithMetadata',
  },
  {
    id: 'metadata-template',
    group: 'Policy',
    title: 'Metadata templates apply/merge',
    detail:
      'Template fields replace or merge into a record; keywords append (deduped, diacritics-folded) or replace, empty template fields never erase.',
    status: 'handled',
    procedure: 'metadataProbe',
  },
  {
    id: 'provenance-manifest',
    group: 'Provenance',
    title: 'Edit log + hash-chained provenance manifest',
    detail:
      'Session/detailed edit-log lines and a tamper-evident assertion chain over title/creator/dates/log; C2PA signing stays status-only.',
    status: 'partial',
    procedure: 'metadataReport',
  },
];

const fold = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function searchMetadataCases(query: string): MetadataCase[] {
  const needle = fold(query.trim());
  if (!needle) return METADATA_CASES;
  return METADATA_CASES.filter((item) =>
    fold(`${item.group} ${item.title} ${item.detail}`).includes(needle),
  );
}

export function metadataSummary() {
  return {
    cases: METADATA_CASES.length,
    handled: METADATA_CASES.filter((item) => item.status === 'handled').length,
    partial: METADATA_CASES.filter((item) => item.status === 'partial').length,
  };
}

/** Normalised File Info record shared by XMP/EXIF/IPTC codecs. */
export interface FileInfo {
  title?: string | undefined;
  author?: string | undefined;
  description?: string | undefined;
  headline?: string | undefined;
  credit?: string | undefined;
  source?: string | undefined;
  instructions?: string | undefined;
  jobIdentifier?: string | undefined;
  keywords: string[];
  copyrightStatus: 'unknown' | 'copyrighted' | 'public-domain';
  copyrightNotice?: string | undefined;
  copyrightUrl?: string | undefined;
  contactEmail?: string | undefined;
  contactPhone?: string | undefined;
  contactAddress?: string | undefined;
  contactCity?: string | undefined;
  contactPostalCode?: string | undefined;
  contactCountry?: string | undefined;
  rating: number;
  label?: string | undefined;
  createdAt?: string | undefined;
  modifiedAt?: string | undefined;
  cameraMake?: string | undefined;
  cameraModel?: string | undefined;
  lensModel?: string | undefined;
  software?: string | undefined;
  exposureTimeSec?: number | undefined;
  fNumber?: number | undefined;
  iso?: number | undefined;
  focalLengthMm?: number | undefined;
  gpsLatitude?: number | undefined;
  gpsLongitude?: number | undefined;
  gpsAltitudeM?: number | undefined;
}

const clean = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
};

const finite = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;

/** Junk-tolerant normalisation: trims, dedupes keywords
 * (diacritics-folded), clamps rating, refuses out-of-range GPS. */
export function normaliseFileInfo(input: Partial<FileInfo>): FileInfo {
  const seen = new Set<string>();
  const keywords: string[] = [];
  for (const keyword of input.keywords ?? []) {
    const value = clean(keyword);
    if (!value) continue;
    const key = fold(value);
    if (seen.has(key)) continue;
    seen.add(key);
    keywords.push(value);
  }
  const latitude = finite(input.gpsLatitude);
  const longitude = finite(input.gpsLongitude);
  return {
    title: clean(input.title),
    author: clean(input.author),
    description: clean(input.description),
    headline: clean(input.headline),
    credit: clean(input.credit),
    source: clean(input.source),
    instructions: clean(input.instructions),
    jobIdentifier: clean(input.jobIdentifier),
    keywords,
    copyrightStatus:
      input.copyrightStatus === 'copyrighted' || input.copyrightStatus === 'public-domain'
        ? input.copyrightStatus
        : 'unknown',
    copyrightNotice: clean(input.copyrightNotice),
    copyrightUrl: clean(input.copyrightUrl),
    contactEmail: clean(input.contactEmail),
    contactPhone: clean(input.contactPhone),
    contactAddress: clean(input.contactAddress),
    contactCity: clean(input.contactCity),
    contactPostalCode: clean(input.contactPostalCode),
    contactCountry: clean(input.contactCountry),
    rating: Math.max(0, Math.min(5, Math.round(finite(input.rating) ?? 0))),
    label: clean(input.label),
    createdAt: clean(input.createdAt),
    modifiedAt: clean(input.modifiedAt),
    cameraMake: clean(input.cameraMake),
    cameraModel: clean(input.cameraModel),
    lensModel: clean(input.lensModel),
    software: clean(input.software),
    exposureTimeSec: finite(input.exposureTimeSec),
    fNumber: finite(input.fNumber),
    iso: finite(input.iso),
    focalLengthMm: finite(input.focalLengthMm),
    gpsLatitude: latitude !== undefined && Math.abs(latitude) <= 90 ? latitude : undefined,
    gpsLongitude: longitude !== undefined && Math.abs(longitude) <= 180 ? longitude : undefined,
    gpsAltitudeM: finite(input.gpsAltitudeM),
  };
}
