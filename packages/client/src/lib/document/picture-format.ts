/**
 * Insert > Illustrations > Pictures engine (Word parity §3): pure
 * picture-format model + insert validation, shared by the editor
 * picture bar and the server `document.insert.*` procedures
 * (auto-MCP). Contract: .agents/notes/requirements/document-insert-pictures.md.
 */

export interface PictureFormatInfo {
  id: string;
  extensions: string[];
  mime: string;
  /** Renders in the browser as-is. */
  browserNative: boolean;
  /** Server converts to PNG on insert (sharp). */
  serverConvert: boolean;
  supported: boolean;
}

export const PICTURE_FORMATS: PictureFormatInfo[] = [
  {
    id: 'png',
    extensions: ['png'],
    mime: 'image/png',
    browserNative: true,
    serverConvert: false,
    supported: true,
  },
  {
    id: 'jpeg',
    extensions: ['jpg', 'jpeg'],
    mime: 'image/jpeg',
    browserNative: true,
    serverConvert: false,
    supported: true,
  },
  {
    id: 'gif',
    extensions: ['gif'],
    mime: 'image/gif',
    browserNative: true,
    serverConvert: false,
    supported: true,
  },
  {
    id: 'bmp',
    extensions: ['bmp'],
    mime: 'image/bmp',
    browserNative: true,
    serverConvert: false,
    supported: true,
  },
  {
    id: 'webp',
    extensions: ['webp'],
    mime: 'image/webp',
    browserNative: true,
    serverConvert: false,
    supported: true,
  },
  {
    id: 'svg',
    extensions: ['svg'],
    mime: 'image/svg+xml',
    browserNative: true,
    serverConvert: false,
    supported: true,
  },
  {
    id: 'tiff',
    extensions: ['tif', 'tiff'],
    mime: 'image/tiff',
    browserNative: false,
    serverConvert: true,
    supported: true,
  },
  {
    id: 'emf',
    extensions: ['emf'],
    mime: 'image/emf',
    browserNative: false,
    serverConvert: false,
    supported: false,
  },
  {
    id: 'wmf',
    extensions: ['wmf'],
    mime: 'image/wmf',
    browserNative: false,
    serverConvert: false,
    supported: false,
  },
];

export const PICTURE_ACCEPT = PICTURE_FORMATS.filter((format) => format.supported)
  .flatMap((format) => format.extensions.map((ext) => `.${ext}`))
  .join(',');

export const MAX_PICTURE_BYTES = 25 * 1024 * 1024;
/** Word text width on A4 with default margins, cm. */
export const TEXT_WIDTH_CM = 16;

function startsWith(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  return signature.every((byte, index) => bytes[offset + index] === byte);
}

/** Magic-byte format detection; extension is only a fallback. */
export function detectPictureFormat(bytes: Uint8Array, name = ''): PictureFormatInfo | null {
  const byId = (id: string) => PICTURE_FORMATS.find((format) => format.id === id) ?? null;
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47])) return byId('png');
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return byId('jpeg');
  if (startsWith(bytes, [0x47, 0x49, 0x46, 0x38])) return byId('gif');
  if (startsWith(bytes, [0x42, 0x4d])) return byId('bmp');
  if (
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)
  ) {
    return byId('webp');
  }
  if (startsWith(bytes, [0x49, 0x49, 0x2a, 0x00]) || startsWith(bytes, [0x4d, 0x4d, 0x00, 0x2a])) {
    return byId('tiff');
  }
  const head = new TextDecoder().decode(bytes.slice(0, 512)).trimStart().toLowerCase();
  if (head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'))) {
    return byId('svg');
  }
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  return PICTURE_FORMATS.find((format) => format.extensions.includes(ext)) ?? null;
}

export interface PictureInsertValidation {
  ok: boolean;
  format: PictureFormatInfo | null;
  error: string | null;
}

export function validatePictureInsert(input: {
  name?: string | undefined;
  mime?: string;
  sizeBytes: number;
  bytes?: Uint8Array;
}): PictureInsertValidation {
  if (!Number.isFinite(input.sizeBytes) || input.sizeBytes <= 0) {
    return { ok: false, format: null, error: 'The picture file is empty.' };
  }
  if (input.sizeBytes > MAX_PICTURE_BYTES) {
    return {
      ok: false,
      format: null,
      error: `Pictures up to ${MAX_PICTURE_BYTES / (1024 * 1024)} MB can be inserted.`,
    };
  }
  const format =
    (input.bytes ? detectPictureFormat(input.bytes, input.name ?? '') : null) ??
    PICTURE_FORMATS.find((entry) => entry.mime === input.mime) ??
    detectPictureFormat(new Uint8Array(), input.name ?? '');
  if (!format) {
    return { ok: false, format: null, error: 'That file is not a supported picture.' };
  }
  if (!format.supported) {
    return {
      ok: false,
      format,
      error: `${format.id.toUpperCase()} pictures cannot be decoded here; convert to PNG or SVG first.`,
    };
  }
  return { ok: true, format, error: null };
}

/** "IMG_2041-final.png" -> "IMG 2041 final". */
export function altTextFromFilename(name: string): string {
  return name
    .replace(/\.[^.]+$/, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);
}

export interface PictureCrop {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface PictureFormat {
  widthCm: number | null;
  heightCm: number | null;
  lockAspect: boolean;
  crop: PictureCrop;
  brightness: number;
  contrast: number;
  saturation: number;
  borderColor: string | null;
  borderWidthPt: number;
  altText: string;
  decorative: boolean;
}

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, num));
}

function sizeOrNull(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null;
  return Math.min(100, Math.max(0.1, Math.round(value * 100) / 100));
}

function normalizeCrop(input: Partial<PictureCrop> | null | undefined): PictureCrop {
  const crop: PictureCrop = {
    left: clamp(input?.left, 0, 90, 0),
    top: clamp(input?.top, 0, 90, 0),
    right: clamp(input?.right, 0, 90, 0),
    bottom: clamp(input?.bottom, 0, 90, 0),
  };
  // Opposite sides must leave at least 5% of the picture visible.
  for (const [a, b] of [
    ['left', 'right'],
    ['top', 'bottom'],
  ] as const) {
    const total = crop[a] + crop[b];
    if (total > 95) {
      crop[a] = (crop[a] / total) * 95;
      crop[b] = (crop[b] / total) * 95;
    }
  }
  return crop;
}

/** Trust boundary: junk repairs to stock picture formatting. */
export function normalizePictureFormat(input: unknown): PictureFormat {
  const raw = (input && typeof input === 'object' ? input : {}) as Partial<PictureFormat>;
  const borderColor =
    typeof raw.borderColor === 'string' && /^#[0-9a-f]{6}$/i.test(raw.borderColor)
      ? raw.borderColor.toLowerCase()
      : null;
  return {
    widthCm: sizeOrNull(raw.widthCm),
    heightCm: sizeOrNull(raw.heightCm),
    lockAspect: raw.lockAspect !== false,
    crop: normalizeCrop(raw.crop),
    brightness: clamp(raw.brightness, -100, 100, 0),
    contrast: clamp(raw.contrast, -100, 100, 0),
    saturation: clamp(raw.saturation, -100, 100, 0),
    borderColor,
    borderWidthPt: clamp(raw.borderWidthPt, 0, 12, 0),
    altText: typeof raw.altText === 'string' ? raw.altText.slice(0, 500) : '',
    decorative: raw.decorative === true,
  };
}

/** Natural size at 96 dpi, capped at the text width (Word insert size). */
export function defaultPictureFormat(
  naturalWidth: number,
  naturalHeight: number,
  altText = '',
): PictureFormat {
  const format = normalizePictureFormat({ altText });
  if (naturalWidth > 0 && naturalHeight > 0) {
    const widthCm = Math.min(TEXT_WIDTH_CM, (naturalWidth / 96) * 2.54);
    format.widthCm = Math.round(widthCm * 100) / 100;
    format.heightCm = Math.round(widthCm * (naturalHeight / naturalWidth) * 100) / 100;
  }
  return format;
}

/** Word size-dialog maths: locked aspect derives the other side. */
export function resizePicture(
  format: PictureFormat,
  patch: { widthCm?: number | null; heightCm?: number | null },
  naturalAspect: number,
): PictureFormat {
  const next = normalizePictureFormat({ ...format, ...patch });
  if (!next.lockAspect || !(naturalAspect > 0)) return next;
  if (patch.widthCm != null && patch.heightCm == null && next.widthCm) {
    next.heightCm = Math.round((next.widthCm / naturalAspect) * 100) / 100;
  } else if (patch.heightCm != null && patch.widthCm == null && next.heightCm) {
    next.widthCm = Math.round(next.heightCm * naturalAspect * 100) / 100;
  }
  return next;
}

export const CROP_ASPECT_PRESETS: { id: string; label: string; ratio: number | null }[] = [
  { id: 'free', label: 'Free', ratio: null },
  { id: '1-1', label: '1:1', ratio: 1 },
  { id: '4-3', label: '4:3', ratio: 4 / 3 },
  { id: '3-2', label: '3:2', ratio: 3 / 2 },
  { id: '16-9', label: '16:9', ratio: 16 / 9 },
];

/** Centred crop percentages that yield `ratio` from the natural size. */
export function cropForAspect(
  naturalWidth: number,
  naturalHeight: number,
  ratio: number | null,
): PictureCrop {
  const none: PictureCrop = { left: 0, top: 0, right: 0, bottom: 0 };
  if (!ratio || naturalWidth <= 0 || naturalHeight <= 0) return none;
  const natural = naturalWidth / naturalHeight;
  if (Math.abs(natural - ratio) < 0.001) return none;
  if (natural > ratio) {
    const side = ((1 - ratio / natural) / 2) * 100;
    return { ...none, left: side, right: side };
  }
  const side = ((1 - natural / ratio) / 2) * 100;
  return { ...none, top: side, bottom: side };
}

/** Word Reset Picture: natural size, no crop/corrections/border. */
export function resetPictureFormat(
  format: PictureFormat,
  naturalWidth: number,
  naturalHeight: number,
): PictureFormat {
  return defaultPictureFormat(naturalWidth, naturalHeight, format.altText);
}

export const COMPRESS_PPI_PRESETS = [96, 150, 220, 330];

/** Target pixels for compressing to a print resolution; never upscales. */
export function compressPlan(input: {
  naturalWidth: number;
  naturalHeight: number;
  widthCm: number | null;
  ppi: number;
}): { width: number; height: number; scale: number } {
  const ppi = clamp(input.ppi, 36, 600, 150);
  const displayCm = input.widthCm && input.widthCm > 0 ? input.widthCm : TEXT_WIDTH_CM;
  const targetWidth = Math.round((displayCm / 2.54) * ppi);
  const scale = input.naturalWidth > 0 ? Math.min(1, targetWidth / input.naturalWidth) : 1;
  return {
    width: Math.max(1, Math.round(input.naturalWidth * scale)),
    height: Math.max(1, Math.round(input.naturalHeight * scale)),
    scale,
  };
}

/** Editor/HTML rendering of a picture format, as a style string. */
export function pictureCssStyle(format: PictureFormat): string {
  const parts: string[] = [];
  if (format.widthCm) parts.push(`width:${format.widthCm}cm`);
  if (format.heightCm) parts.push(`height:${format.heightCm}cm`);
  const filters: string[] = [];
  if (format.brightness) filters.push(`brightness(${1 + format.brightness / 100})`);
  if (format.contrast) filters.push(`contrast(${1 + format.contrast / 100})`);
  if (format.saturation) filters.push(`saturate(${1 + format.saturation / 100})`);
  if (filters.length) parts.push(`filter:${filters.join(' ')}`);
  const { left, top, right, bottom } = format.crop;
  if (left || top || right || bottom) {
    parts.push(`clip-path:inset(${top}% ${right}% ${bottom}% ${left}%)`);
  }
  if (format.borderColor && format.borderWidthPt > 0) {
    parts.push(`border:${format.borderWidthPt}pt solid ${format.borderColor}`);
  }
  return parts.join(';');
}
