import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  type AccessibilityPrefs,
  applyCubeLut,
  decodeBmp,
  decodeIcoPng,
  decodePnm,
  decodeTga,
  decodeWbmp,
  detectFormat,
  encodeBmp,
  encodeIco,
  encodePnm,
  encodeTga,
  encodeWbmp,
  formatByExtension,
  normalizeAccessibility,
  type RawImage,
} from '@dockflow/plugin-image/functions/image-access-formats';
import sharp from 'sharp';
import {
  compositeFloatLayers,
  compositeRaw,
  exportImage,
  exportPng,
  type HdrExportOptions,
  type ImageDocument,
  newId,
  openPsd,
  savePsd,
} from './image-core';
import { decodeExrToFloatTiff, decodeExternalImage, needsExternalDecoder } from './image-decoders';
import { depth16MasterTiff, floatMasterFromTiff, previewPngBase64 } from './image-depth';
import { decodeRadianceHdr } from './image-exr-hdr';
import { floatTiff, floatTiffInfo, floatTiffPixels } from './image-hdr';
import {
  applyIccExportPolicy,
  type ColourPolicy,
  convertDocForIccExport,
  embedProfileInExport,
  honourProfileOnOpen,
  ICC_EXPORT_FORMATS,
  type IccExportOptions,
  iccExportSpace,
  type ProfileOnOpenAction,
  stripEmbeddedProfile,
} from './image-icc';
import { encodeJpeg2000, type Jpeg2000WriteOptions } from './image-jpeg2000';
import { encodeJxlFromPng, type JxlWriteOptions } from './image-jxl';
import {
  decodeLegacyFormat,
  encodeLegacyFormat,
  isLegacyFormat,
  type LegacyWriteOptions,
} from './image-legacy-formats';

/**
 * Slice 14 server side: accessibility preferences persistence (§25,
 * `_accessibility.json` beside the account's image documents, excluded
 * from the document list) and the §26 format engine — export/import for
 * the formats sharp/ag-psd do not cover (BMP/TGA/PNM/ICO/WBMP via the
 * pure codecs) plus routing for the ones they do. All shaping lives in
 * `plugins/image/functions/image-access-formats.ts`; this file is I/O + rendering.
 */

const root = join(process.cwd(), 'data', 'image-docs');
const dirFor = (userId: string) => join(root, userId.replace(/[^\w-]/g, ''));
const prefsFileFor = (userId: string) => join(dirFor(userId), '_accessibility.json');

export async function loadAccessibilityPrefs(userId: string): Promise<AccessibilityPrefs> {
  try {
    return normalizeAccessibility(JSON.parse(await readFile(prefsFileFor(userId), 'utf8')));
  } catch {
    return normalizeAccessibility(null);
  }
}

export async function saveAccessibilityPrefs(
  userId: string,
  prefs: unknown,
): Promise<AccessibilityPrefs> {
  const normalized = normalizeAccessibility(prefs);
  await mkdir(dirFor(userId), { recursive: true });
  await writeFile(prefsFileFor(userId), JSON.stringify(normalized));
  return normalized;
}

export const EXPORT_FORMATS = [
  'png',
  'jpeg',
  'webp',
  'tiff',
  'gif',
  'avif',
  'psd',
  'psb',
  'bmp',
  'tga',
  'ppm',
  'pgm',
  'pbm',
  'pam',
  'ico',
  'wbmp',
  'exr',
  'hdr',
  'cineon',
  'dpx',
  'pcx',
  'sgi',
  'iff',
  'jp2',
  'jxl',
] as const;
export type ExportFormatId = (typeof EXPORT_FORMATS)[number];

const MIME: Record<string, string> = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  tiff: 'image/tiff',
  gif: 'image/gif',
  avif: 'image/avif',
  psd: 'image/vnd.adobe.photoshop',
  psb: 'image/vnd.adobe.photoshop',
  bmp: 'image/bmp',
  tga: 'image/x-tga',
  ppm: 'image/x-portable-pixmap',
  pgm: 'image/x-portable-graymap',
  pbm: 'image/x-portable-bitmap',
  pam: 'image/x-portable-arbitrarymap',
  ico: 'image/x-icon',
  wbmp: 'image/vnd.wap.wbmp',
  exr: 'image/x-exr',
  hdr: 'image/vnd.radiance',
  cineon: 'image/x-cineon',
  dpx: 'image/x-dpx',
  pcx: 'image/x-pcx',
  sgi: 'image/x-rgb',
  iff: 'image/x-ilbm',
  jp2: 'image/jp2',
  jxl: 'image/jxl',
};

async function compositeImage(doc: ImageDocument): Promise<RawImage> {
  const raw = await compositeRaw(doc);
  return { width: raw.width, height: raw.height, data: new Uint8Array(raw.data) };
}

export async function exportDocumentFormat(
  doc: ImageDocument,
  format: ExportFormatId,
  quality = 90,
  hdr: HdrExportOptions = {},
  legacy: LegacyWriteOptions = {},
  jpeg2000: Jpeg2000WriteOptions = {},
  icc: IccExportOptions = {},
  jxl: JxlWriteOptions = {},
): Promise<{
  name: string;
  mimeType: string;
  dataBase64: string;
  bytes: number;
  icc: { embedded: boolean; space: string | null };
}> {
  // ICC policy: PSD/PSB/TIFF/WebP/AVIF/JPEG/PNG/JXL embed the authored
  // profile for the document (or chosen) space by default, converting
  // pixels when the space differs; embedding explicitly requested
  // for a format with no carrier refuses by name.
  if (icc.embed === true && format === 'jp2')
    throw new Error(
      'ICC profile embed refused for JP2 via icc options: JPEG 2000 carries its profile through the jp2EmbedProfile option.',
    );
  const iccDoc = ICC_EXPORT_FORMATS.includes(format)
    ? await convertDocForIccExport(doc, format, icc)
    : doc;
  let buffer: Buffer;
  if (format === 'jxl') {
    // JPEG XL encodes through ffmpeg/libjxl from the PNG composite
    // (16-bit for 16/32-bit documents); the authored profile rides
    // the PNG iCCP chunk into the codestream metadata. Lossless,
    // quality (distance) and alpha are configurable.
    const png = await exportImage(iccDoc, 'png', quality, 1, hdr);
    const tagged =
      icc.embed === false ? png : embedProfileInExport('png', png, iccExportSpace(doc, icc));
    buffer = await encodeJxlFromPng(tagged, {
      lossless: jxl.lossless,
      quality: jxl.lossless === false ? (jxl.quality ?? quality) : jxl.quality,
      alpha: jxl.alpha,
      effort: jxl.effort,
    });
  } else if (format === 'jp2') {
    // JPEG 2000 exports from the float composite via ffmpeg/
    // libopenjpeg; 16-bit documents keep their depth by default.
    const rgba = await compositeFloatLayers(doc.layers, doc.width, doc.height);
    buffer = await encodeJpeg2000(doc.width, doc.height, rgba, {
      ...jpeg2000,
      bitDepth: jpeg2000.bitDepth ?? ((doc.bitDepth ?? 8) >= 16 ? 16 : 8),
    });
  } else if (isLegacyFormat(format)) {
    // Legacy/film formats export from the float composite, like
    // EXR/HDR: density/16-bit forms keep the master headroom.
    const rgba = await compositeFloatLayers(doc.layers, doc.width, doc.height);
    buffer = encodeLegacyFormat(format, doc.width, doc.height, rgba, {
      bitDepth:
        legacy.bitDepth ?? (format === 'sgi' ? ((doc.bitDepth ?? 8) >= 16 ? 16 : 8) : undefined),
      alpha: legacy.alpha,
      compression: legacy.compression,
      cineonMode: legacy.cineonMode,
      dpxTransfer: legacy.dpxTransfer,
    });
  } else if (format === 'psd' || format === 'psb')
    buffer = await savePsd(iccDoc, { psb: format === 'psb', embedProfile: icc.embed ?? true });
  else if (['png', 'jpeg', 'webp', 'tiff', 'gif', 'avif', 'exr', 'hdr'].includes(format)) {
    buffer = await exportImage(iccDoc, format as 'png', quality, 1, hdr);
  } else {
    const img = await compositeImage(doc);
    const encoded =
      format === 'bmp'
        ? encodeBmp(img)
        : format === 'tga'
          ? encodeTga(img)
          : format === 'wbmp'
            ? encodeWbmp(img)
            : format === 'ico'
              ? encodeIco(
                  new Uint8Array(
                    await sharp(await exportPng(doc))
                      .resize(Math.min(256, doc.width), Math.min(256, doc.height), {
                        fit: 'inside',
                      })
                      .png()
                      .toBuffer(),
                  ),
                  Math.min(256, doc.width),
                  Math.min(256, doc.height),
                )
              : encodePnm(img, format as 'ppm' | 'pgm' | 'pbm' | 'pam');
    buffer = Buffer.from(encoded);
  }
  if (format !== 'psd' && format !== 'psb')
    buffer = applyIccExportPolicy(format, buffer, iccDoc, icc);
  const ext =
    format === 'jpeg'
      ? 'jpg'
      : format === 'cineon'
        ? 'cin'
        : format === 'jp2'
          ? (jpeg2000.container ?? 'jp2')
          : format;
  return {
    name: `${doc.name.replace(/\.[^.]+$/, '')}.${ext}`,
    mimeType:
      format === 'jp2' && jpeg2000.container === 'jpx'
        ? 'image/jpx'
        : format === 'jp2' && jpeg2000.container === 'j2k'
          ? 'image/j2k'
          : (MIME[format] ?? ''),
    dataBase64: buffer.toString('base64'),
    bytes: buffer.length,
    icc: {
      embedded: ICC_EXPORT_FORMATS.includes(format) && icc.embed !== false,
      space:
        ICC_EXPORT_FORMATS.includes(format) && icc.embed !== false
          ? iccExportSpace(doc, icc)
          : null,
    },
  };
}

async function rawToPngBase64(img: RawImage): Promise<string> {
  const png = await sharp(Buffer.from(img.data), {
    raw: { width: img.width, height: img.height, channels: 4 },
  })
    .png()
    .toBuffer();
  return png.toString('base64');
}

/** Open a dropped/imported file as a new document. Codec formats decode
 * through the pure codecs; everything else goes through sharp (which
 * reports honestly when the host build lacks a decoder). */
export async function importDocumentFormat(
  name: string,
  buffer: Buffer,
  options: {
    profileAction?: ProfileOnOpenAction | undefined;
    workingSpaceId?: 'srgb' | 'adobe-rgb' | 'prophoto' | 'display-p3' | undefined;
    policy?: ColourPolicy | undefined;
  } = {},
): Promise<{
  doc: ImageDocument;
  format: string | null;
  profile: Awaited<ReturnType<typeof honourProfileOnOpen>>['profile'];
}> {
  const imported = await importDocumentFormatInner(name, buffer);
  if (!imported.format) return { ...imported, profile: null };
  const honoured = await honourProfileOnOpen(imported.doc, imported.format, buffer, {
    action: options.profileAction,
    workingSpaceId: options.workingSpaceId,
    policy: options.policy,
  });
  return { doc: honoured.doc, format: imported.format, profile: honoured.profile };
}

async function importDocumentFormatInner(
  name: string,
  buffer: Buffer,
): Promise<{ doc: ImageDocument; format: string | null }> {
  const detected = detectFormat(new Uint8Array(buffer));
  const byExt = formatByExtension(name.split('.').pop() ?? '')?.id ?? null;
  const format = detected ?? byExt;
  if (format === 'psd' || format === 'psb') {
    return { format, doc: await openPsd(name, buffer) };
  }
  if (format === 'exr' || format === 'hdr') {
    // HDR imports land as 32-bit documents with a float master; the
    // layer PNG is the clamped preview cache, never the record.
    const master =
      format === 'exr'
        ? await decodeExrToFloatTiff(buffer)
        : (() => {
            const image = decodeRadianceHdr(buffer);
            return floatTiff(image.width, image.height, image.rgba);
          })();
    const pixels = floatTiffPixels(master);
    if (!pixels) throw new Error(`${name}: HDR decode produced no float master.`);
    const blank = await sharp({
      create: {
        width: pixels.width,
        height: pixels.height,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .png()
      .toBuffer();
    return {
      format,
      doc: {
        id: newId(),
        name,
        width: pixels.width,
        height: pixels.height,
        updatedAt: new Date().toISOString(),
        bitDepth: 32,
        layers: [
          {
            id: newId(),
            name: 'Background',
            visible: true,
            opacity: 1,
            blendMode: 'normal',
            pngBase64: await previewPngBase64(pixels.rgba, pixels.width, pixels.height),
            floatTiffBase64: master.toString('base64'),
            floatMasterBitDepth: 32,
          },
          {
            id: newId(),
            name: 'Layer 1',
            visible: true,
            opacity: 1,
            blendMode: 'normal',
            pngBase64: blank.toString('base64'),
          },
        ],
      },
    };
  }
  if (isLegacyFormat(format)) {
    const image = decodeLegacyFormat(format, buffer);
    const blank = await sharp({
      create: {
        width: image.width,
        height: image.height,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .png()
      .toBuffer();
    return {
      format,
      doc: {
        id: newId(),
        name,
        width: image.width,
        height: image.height,
        updatedAt: new Date().toISOString(),
        ...(image.masterBitDepth ? { bitDepth: image.masterBitDepth } : {}),
        layers: [
          {
            id: newId(),
            name: 'Background',
            visible: true,
            opacity: 1,
            blendMode: 'normal',
            pngBase64: await rawToPngBase64({
              width: image.width,
              height: image.height,
              data: image.data,
            }),
            ...(image.linear && image.masterBitDepth
              ? {
                  floatTiffBase64: floatTiff(image.width, image.height, image.linear).toString(
                    'base64',
                  ),
                  floatMasterBitDepth: image.masterBitDepth,
                }
              : {}),
          },
          {
            id: newId(),
            name: 'Layer 1',
            visible: true,
            opacity: 1,
            blendMode: 'normal',
            pngBase64: blank.toString('base64'),
          },
        ],
      },
    };
  }
  // Depth-carrying TIFF/PNG (16-bit integer, 16-bit half or 32-bit
  // float) opens at its depth: float master on the layer, clamped
  // preview cache beside it, document bitDepth following — never
  // spent to an 8-bit document by the generic sharp decode below.
  if (!isLegacyFormat(format)) {
    const floatMaster = floatMasterFromTiff(buffer);
    const depth16 = floatMaster ? null : await depth16MasterTiff(buffer);
    const master = floatMaster?.master ?? depth16;
    if (master) {
      const pixels = floatTiffPixels(master);
      if (!pixels) throw new Error(`${name}: depth decode produced no master.`);
      const masterBitDepth = floatMaster ? (32 as const) : (16 as const);
      const blank = await sharp({
        create: {
          width: pixels.width,
          height: pixels.height,
          channels: 4,
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        },
      })
        .png()
        .toBuffer();
      return {
        format,
        doc: {
          id: newId(),
          name,
          width: pixels.width,
          height: pixels.height,
          updatedAt: new Date().toISOString(),
          bitDepth: masterBitDepth,
          layers: [
            {
              id: newId(),
              name: 'Background',
              visible: true,
              opacity: 1,
              blendMode: 'normal',
              pngBase64: await previewPngBase64(pixels.rgba, pixels.width, pixels.height),
              floatTiffBase64: master.toString('base64'),
              floatMasterBitDepth: masterBitDepth,
            },
            {
              id: newId(),
              name: 'Layer 1',
              visible: true,
              opacity: 1,
              blendMode: 'normal',
              pngBase64: blank.toString('base64'),
            },
          ],
        },
      };
    }
  }
  let img: RawImage | null = null;
  const bytes = new Uint8Array(buffer);
  if (format === 'bmp') img = decodeBmp(bytes);
  else if (format === 'tga' || byExt === 'tga') img = decodeTga(bytes);
  else if (format === 'pnm') img = decodePnm(bytes);
  else if (format === 'wbmp' || byExt === 'wbmp') img = decodeWbmp(bytes);
  else if (format === 'ico') {
    const png = decodeIcoPng(bytes);
    const meta = await sharp(Buffer.from(png)).metadata();
    const { data, info } = await sharp(Buffer.from(png))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    img = { width: info.width, height: info.height, data: new Uint8Array(data) };
    void meta;
  }
  if (!img && needsExternalDecoder(format)) {
    // HEIC/JXL/JP2/RAW decode to a depth-carrying intermediate:
    // the master lands on the layer at its depth (16-bit integer
    // or 32-bit float), the PNG is its clamped preview cache —
    // the same landing as place/import, never spent to 8-bit.
    const rawDecoded = await decodeExternalImage(format, buffer);
    // The decoder intermediate may carry the source profile (JXL
    // codestream ICC arrives as PNG iCCP); strip it so libvips
    // decodes stored values and the open decision owns conversion.
    const decoded =
      rawDecoded[0] === 0x89 && rawDecoded[1] === 0x50
        ? stripEmbeddedProfile('png', rawDecoded)
        : rawDecoded;
    const float = floatTiffInfo(decoded);
    const isFloat = float?.bitsPerSample === 32 && float?.sampleFormat === 3;
    const master = isFloat ? decoded : await depth16MasterTiff(decoded);
    if (master) {
      const pixels = floatTiffPixels(master);
      if (!pixels) throw new Error(`${name}: ${format.toUpperCase()} decode produced no master.`);
      const masterBitDepth = isFloat ? (32 as const) : (16 as const);
      const blank = await sharp({
        create: {
          width: pixels.width,
          height: pixels.height,
          channels: 4,
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        },
      })
        .png()
        .toBuffer();
      return {
        format,
        doc: {
          id: newId(),
          name,
          width: pixels.width,
          height: pixels.height,
          updatedAt: new Date().toISOString(),
          bitDepth: masterBitDepth,
          layers: [
            {
              id: newId(),
              name: 'Background',
              visible: true,
              opacity: 1,
              blendMode: 'normal',
              pngBase64: await previewPngBase64(pixels.rgba, pixels.width, pixels.height),
              floatTiffBase64: master.toString('base64'),
              floatMasterBitDepth: masterBitDepth,
            },
            {
              id: newId(),
              name: 'Layer 1',
              visible: true,
              opacity: 1,
              blendMode: 'normal',
              pngBase64: blank.toString('base64'),
            },
          ],
        },
      };
    }
    const { data, info } = await sharp(decoded)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    img = { width: info.width, height: info.height, data: new Uint8Array(data) };
  }
  if (!img) {
    // Decode stored values: the wrapper honours/converts the
    // embedded profile explicitly, so libvips must not convert
    // to sRGB first and double-convert.
    const decodeBuffer = format ? stripEmbeddedProfile(format, buffer) : buffer;
    const { data, info } = await sharp(decodeBuffer)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    img = { width: info.width, height: info.height, data: new Uint8Array(data) };
  }
  const blank = await sharp({
    create: {
      width: img.width,
      height: img.height,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .png()
    .toBuffer();
  return {
    format,
    doc: {
      id: newId(),
      name,
      width: img.width,
      height: img.height,
      updatedAt: new Date().toISOString(),
      layers: [
        {
          id: newId(),
          name: 'Background',
          visible: true,
          opacity: 1,
          blendMode: 'normal',
          pngBase64: await rawToPngBase64(img),
        },
        {
          id: newId(),
          name: 'Layer 1',
          visible: true,
          opacity: 1,
          blendMode: 'normal',
          pngBase64: blank.toString('base64'),
        },
      ],
    },
  };
}

/** Apply a .cube LUT to the composite, returned as a new top layer PNG. */
export async function lutLayerPng(
  doc: ImageDocument,
  lut: Parameters<typeof applyCubeLut>[1],
): Promise<string> {
  return rawToPngBase64(applyCubeLut(await compositeImage(doc), lut));
}
