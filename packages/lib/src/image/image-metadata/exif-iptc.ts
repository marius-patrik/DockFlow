/**
 * Image slice 28 (§43): EXIF TIFF (IFD0 + ExifIFD + GPSIFD) and IPTC
 * IIM codecs over Uint8Array (no node: imports in shared lib).
 */
import { type FileInfo, normaliseFileInfo } from '@dockflow/lib/image/image-metadata/catalogue';

type Entry =
  | { tag: number; type: 2; values: string }
  | { tag: number; type: 1 | 3 | 4; values: number[] }
  | { tag: number; type: 5 | 10; values: [number, number][] };

const TYPE_SIZE: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };

const rational = (value: number): [number, number] => {
  if (value === 0) return [0, 1];
  const denominator = value < 1 ? 10000 : 100;
  return [Math.round(value * denominator), denominator];
};

const exifDate = (iso?: string) => {
  if (!iso) return undefined;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return undefined;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getUTCFullYear()}:${pad(date.getUTCMonth() + 1)}:${pad(date.getUTCDate())} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}`;
};

const parseExifDate = (value?: string) => {
  const match = value && /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/.exec(value);
  return match
    ? `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${match[6]}.000Z`
    : undefined;
};

const dms = (decimal: number): [number, number][] => {
  const abs = Math.abs(decimal);
  const degrees = Math.floor(abs);
  const minutesFloat = (abs - degrees) * 60;
  const minutes = Math.floor(minutesFloat);
  const seconds = (minutesFloat - minutes) * 60;
  return [[degrees, 1], [minutes, 1], rational(seconds)];
};

/** Build a little-endian TIFF blob ("Exif\0\0" prefix excluded). */
export function buildExifTiff(info: FileInfo): Uint8Array {
  const record = normaliseFileInfo(info);
  const ascii = (tag: number, value?: string): Entry[] =>
    value ? [{ tag, type: 2, values: value }] : [];
  const ifd0: Entry[] = [
    ...ascii(0x010f, record.cameraMake),
    ...ascii(0x0110, record.cameraModel),
    ...ascii(0x0131, record.software),
    ...ascii(0x0132, exifDate(record.modifiedAt)),
    ...ascii(0x013b, record.author),
    ...ascii(0x010e, record.description),
    ...ascii(0x8298, record.copyrightNotice),
  ];
  const exif: Entry[] = [
    ...(record.exposureTimeSec !== undefined
      ? [{ tag: 0x829a, type: 5 as const, values: [rational(record.exposureTimeSec)] }]
      : []),
    ...(record.fNumber !== undefined
      ? [{ tag: 0x829d, type: 5 as const, values: [rational(record.fNumber)] }]
      : []),
    ...(record.iso !== undefined
      ? [{ tag: 0x8827, type: 3 as const, values: [Math.round(record.iso)] }]
      : []),
    ...ascii(0x9003, exifDate(record.createdAt)),
    ...(record.focalLengthMm !== undefined
      ? [{ tag: 0x920a, type: 5 as const, values: [rational(record.focalLengthMm)] }]
      : []),
    ...ascii(0xa434, record.lensModel),
  ];
  const gps: Entry[] = [];
  if (record.gpsLatitude !== undefined) {
    gps.push(
      { tag: 1, type: 2, values: record.gpsLatitude >= 0 ? 'N' : 'S' },
      { tag: 2, type: 5, values: dms(record.gpsLatitude) },
    );
  }
  if (record.gpsLongitude !== undefined) {
    gps.push(
      { tag: 3, type: 2, values: record.gpsLongitude >= 0 ? 'E' : 'W' },
      { tag: 4, type: 5, values: dms(record.gpsLongitude) },
    );
  }
  if (record.gpsAltitudeM !== undefined) {
    gps.push(
      { tag: 5, type: 1, values: [record.gpsAltitudeM < 0 ? 1 : 0] },
      { tag: 6, type: 5, values: [rational(Math.abs(record.gpsAltitudeM))] },
    );
  }

  // Layout: header(8) IFD0, ExifIFD, GPSIFD, then overflow data.
  const ifdSize = (entries: Entry[]) => 2 + entries.length * 12 + 4;
  const ifd0Count = ifd0.length + (exif.length ? 1 : 0) + (gps.length ? 1 : 0);
  const exifOffset = 8 + ifdSize(Array.from({ length: ifd0Count }));
  const gpsOffset = exifOffset + (exif.length ? ifdSize(exif) : 0);
  let dataOffset = gpsOffset + (gps.length ? ifdSize(gps) : 0);

  const chunks: { offset: number; bytes: Uint8Array }[] = [];
  const encoder = new TextEncoder();
  const entryBytes = (entry: Entry): Uint8Array => {
    if (entry.type === 2) return encoder.encode(`${entry.values}\0`);
    const size = TYPE_SIZE[entry.type]! * entry.values.length;
    const bytes = new Uint8Array(size);
    const view = new DataView(bytes.buffer);
    entry.values.forEach((value, index) => {
      if (entry.type === 3) view.setUint16(index * 2, value as number, true);
      else if (entry.type === 4) view.setUint32(index * 4, value as number, true);
      else if (entry.type === 5 || entry.type === 10) {
        const [num, den] = value as [number, number];
        if (entry.type === 5) {
          view.setUint32(index * 8, num, true);
          view.setUint32(index * 8 + 4, den, true);
        } else {
          view.setInt32(index * 8, num, true);
          view.setInt32(index * 8 + 4, den, true);
        }
      } else bytes[index] = value as number;
    });
    return bytes;
  };
  const countOf = (entry: Entry) =>
    entry.type === 2 ? encoder.encode(entry.values).length + 1 : entry.values.length;

  const writeIfd = (entries: Entry[], offset: number) => {
    const sorted = [...entries].sort((a, b) => a.tag - b.tag);
    const bytes = new Uint8Array(ifdSize(sorted));
    const view = new DataView(bytes.buffer);
    view.setUint16(0, sorted.length, true);
    sorted.forEach((entry, index) => {
      const at = 2 + index * 12;
      const data = entryBytes(entry);
      view.setUint16(at, entry.tag, true);
      view.setUint16(at + 2, entry.type, true);
      view.setUint32(at + 4, countOf(entry), true);
      if (data.length <= 4) bytes.set(data, at + 8);
      else {
        view.setUint32(at + 8, dataOffset, true);
        chunks.push({ offset: dataOffset, bytes: data });
        dataOffset += data.length + (data.length % 2);
      }
    });
    chunks.push({ offset, bytes });
  };

  const pointers: Entry[] = [
    ...(exif.length ? [{ tag: 0x8769, type: 4 as const, values: [exifOffset] }] : []),
    ...(gps.length ? [{ tag: 0x8825, type: 4 as const, values: [gpsOffset] }] : []),
  ];
  writeIfd([...ifd0, ...pointers], 8);
  if (exif.length) writeIfd(exif, exifOffset);
  if (gps.length) writeIfd(gps, gpsOffset);

  const out = new Uint8Array(Math.max(dataOffset, 8));
  const view = new DataView(out.buffer);
  out.set([0x49, 0x49], 0);
  view.setUint16(2, 42, true);
  view.setUint32(4, 8, true);
  for (const chunk of chunks) out.set(chunk.bytes, chunk.offset);
  return out;
}

interface RawEntry {
  type: number;
  count: number;
  valueOffset: number;
}

/** Parse a TIFF blob (either byte order) into a File Info record. */
export function parseExifTiff(bytes: Uint8Array): FileInfo {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const little = bytes[0] === 0x49 && bytes[1] === 0x49;
  const big = bytes[0] === 0x4d && bytes[1] === 0x4d;
  if ((!little && !big) || bytes.length < 8) return normaliseFileInfo({ keywords: [] });
  const u16 = (at: number) => view.getUint16(at, little);
  const u32 = (at: number) => view.getUint32(at, little);

  const readIfd = (offset: number): Map<number, RawEntry> => {
    const entries = new Map<number, RawEntry>();
    if (offset + 2 > bytes.length) return entries;
    const count = u16(offset);
    for (let i = 0; i < count; i++) {
      const at = offset + 2 + i * 12;
      if (at + 12 > bytes.length) break;
      entries.set(u16(at), { type: u16(at + 2), count: u32(at + 4), valueOffset: at + 8 });
    }
    return entries;
  };
  const dataAt = (entry: RawEntry) => {
    const size = (TYPE_SIZE[entry.type] ?? 1) * entry.count;
    return size <= 4 ? entry.valueOffset : u32(entry.valueOffset);
  };
  const ascii = (entries: Map<number, RawEntry>, tag: number) => {
    const entry = entries.get(tag);
    if (!entry) return undefined;
    const at = dataAt(entry);
    const raw = bytes.subarray(at, Math.min(bytes.length, at + entry.count));
    const end = raw.indexOf(0);
    return new TextDecoder().decode(end >= 0 ? raw.subarray(0, end) : raw).trim() || undefined;
  };
  const numbers = (entries: Map<number, RawEntry>, tag: number): number[] => {
    const entry = entries.get(tag);
    if (!entry) return [];
    const at = dataAt(entry);
    const out: number[] = [];
    for (let i = 0; i < entry.count; i++) {
      if (entry.type === 3) out.push(u16(at + i * 2));
      else if (entry.type === 4) out.push(u32(at + i * 4));
      else if (entry.type === 5) {
        const den = u32(at + i * 8 + 4);
        out.push(den ? u32(at + i * 8) / den : 0);
      } else if (entry.type === 10) {
        const den = view.getInt32(at + i * 8 + 4, little);
        out.push(den ? view.getInt32(at + i * 8, little) / den : 0);
      } else if (entry.type === 1 || entry.type === 7) out.push(bytes[at + i] ?? 0);
    }
    return out;
  };
  const first = (entries: Map<number, RawEntry>, tag: number) => numbers(entries, tag)[0];
  const decimal = (values: number[], ref?: string) => {
    if (values.length < 3) return undefined;
    const magnitude = values[0]! + values[1]! / 60 + values[2]! / 3600;
    return ref === 'S' || ref === 'W' ? -magnitude : magnitude;
  };

  const ifd0 = readIfd(u32(4));
  const exifOffset = first(ifd0, 0x8769);
  const gpsOffset = first(ifd0, 0x8825);
  const exif = exifOffset ? readIfd(exifOffset) : new Map<number, RawEntry>();
  const gps = gpsOffset ? readIfd(gpsOffset) : new Map<number, RawEntry>();
  const altitude = first(gps, 6);
  const altitudeRef = first(gps, 5);
  return normaliseFileInfo({
    cameraMake: ascii(ifd0, 0x010f),
    cameraModel: ascii(ifd0, 0x0110),
    software: ascii(ifd0, 0x0131),
    modifiedAt: parseExifDate(ascii(ifd0, 0x0132)),
    author: ascii(ifd0, 0x013b),
    description: ascii(ifd0, 0x010e),
    copyrightNotice: ascii(ifd0, 0x8298),
    keywords: [],
    exposureTimeSec: first(exif, 0x829a),
    fNumber: first(exif, 0x829d),
    iso: first(exif, 0x8827),
    createdAt: parseExifDate(ascii(exif, 0x9003)),
    focalLengthMm: first(exif, 0x920a),
    lensModel: ascii(exif, 0xa434),
    gpsLatitude: decimal(numbers(gps, 2), ascii(gps, 1)),
    gpsLongitude: decimal(numbers(gps, 4), ascii(gps, 3)),
    gpsAltitudeM: altitude === undefined ? undefined : altitudeRef === 1 ? -altitude : altitude,
  });
}

const IPTC_FIELDS: [number, keyof FileInfo][] = [
  [5, 'title'],
  [55, 'createdAt'],
  [80, 'author'],
  [105, 'headline'],
  [110, 'credit'],
  [115, 'source'],
  [116, 'copyrightNotice'],
  [120, 'description'],
];

/** Encode IPTC IIM (record 2) with the 1:90 UTF-8 marker. */
export function encodeIptc(info: FileInfo): Uint8Array {
  const record = normaliseFileInfo(info);
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const push = (recordNo: number, dataset: number, data: Uint8Array) => {
    const header = new Uint8Array(5);
    header.set([0x1c, recordNo, dataset, (data.length >> 8) & 0xff, data.length & 0xff]);
    chunks.push(header, data);
  };
  push(1, 90, encoder.encode('\x1b%G'));
  for (const [dataset, field] of IPTC_FIELDS) {
    let value = record[field] as string | undefined;
    if (dataset === 55 && value) value = value.slice(0, 10).replace(/-/g, '');
    if (value) push(2, dataset, encoder.encode(value));
  }
  for (const keyword of record.keywords) push(2, 25, encoder.encode(keyword));
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

/** Decode IPTC IIM datasets into a File Info record. */
export function decodeIptc(bytes: Uint8Array): FileInfo {
  const fields: Partial<FileInfo> = { keywords: [] };
  const decoder = new TextDecoder();
  let at = 0;
  while (at + 5 <= bytes.length) {
    if (bytes[at] !== 0x1c) {
      at++;
      continue;
    }
    const recordNo = bytes[at + 1]!;
    const dataset = bytes[at + 2]!;
    const length = (bytes[at + 3]! << 8) | bytes[at + 4]!;
    const data = bytes.subarray(at + 5, Math.min(bytes.length, at + 5 + length));
    if (recordNo === 2) {
      const text = decoder.decode(data).trim();
      if (dataset === 25) fields.keywords!.push(text);
      else {
        const field = IPTC_FIELDS.find(([id]) => id === dataset)?.[1];
        if (field === 'createdAt' && /^\d{8}$/.test(text))
          fields.createdAt = `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6, 8)}T00:00:00.000Z`;
        else if (field) (fields as Record<string, unknown>)[field] = text;
      }
    }
    at += 5 + length;
  }
  return normaliseFileInfo(fields);
}
