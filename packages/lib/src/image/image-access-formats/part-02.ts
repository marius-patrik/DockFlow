/** Part 2 of 4 — split from ../image-access-formats.ts; entry re-exports all parts. */
import { type ImageLocale, intlLocale, L } from '@dockflow/lib/image/image-access-formats/part-01';

/** High-contrast UI palette (all pairs ≥ 7:1 on their background). */
export const HIGH_CONTRAST_PALETTE = {
  background: '#000000',
  surface: '#0a0a0a',
  text: '#ffffff',
  mutedText: '#e8e8e8',
  accent: '#ffff00',
  accentText: '#000000',
  focusRing: '#00ffff',
  danger: '#ff6b6b',
  success: '#7dff8a',
  border: '#ffffff',
} as const;

/* ---------------- i18n helpers ---------------- */

export function formatLocaleNumber(value: number, locale: ImageLocale, fractionDigits = 0): string {
  return new Intl.NumberFormat(intlLocale(locale), {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(value);
}
export function formatLocaleDate(iso: string, locale: ImageLocale): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(intlLocale(locale), {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(d);
}
export function formatLocaleBytes(bytes: number, locale: ImageLocale): string {
  const units = ['B', 'kB', 'MB', 'GB'];
  let v = bytes;
  let u = 0;
  while (v >= 1024 && u < units.length - 1) {
    v /= 1024;
    u++;
  }
  return `${formatLocaleNumber(v, locale, u === 0 ? 0 : 1)} ${units[u]}`;
}

/** CS/SK diacritics sample used to verify type-tool font fallback. */
export const DIACRITICS_SAMPLE =
  'Příliš žluťoučký kůň úpěl ďábelské ódy — Ľubomír Ŕa Ňu Ťa Ďa Ää Ôô';
export const hasDiacritics = (text: string) =>
  [...text].some((ch) => (ch.codePointAt(0) ?? 0) > 127);

/** Rich tooltips for the main tools, localised with a stated fallback. */
export const TOOL_TOOLTIPS: Record<string, Record<ImageLocale, string>> = {
  brush: L(
    'Brush (B) — paint with the foreground colour',
    'Štětec (B) — malování barvou popředí',
    'Štetec (B) — maľovanie farbou popredia',
  ),
  eraser: L(
    'Eraser (E) — erase to transparency or background',
    'Guma (E) — mazání do průhlednosti',
    'Guma (E) — mazanie do priehľadnosti',
  ),
  crop: L(
    'Crop (C) — trim the canvas',
    'Oříznutí (C) — oříznout plátno',
    'Orezať (C) — orezať plátno',
  ),
  type: L(
    'Type (T) — add editable text',
    'Text (T) — přidat upravitelný text',
    'Text (T) — pridať upraviteľný text',
  ),
  eyedropper: L(
    'Eyedropper (I) — sample a colour',
    'Kapátko (I) — vzorkovat barvu',
    'Kvapkadlo (I) — vzorkovať farbu',
  ),
  move: L(
    'Move (V) — move the active layer',
    'Přesun (V) — přesunout aktivní vrstvu',
    'Presun (V) — presunúť aktívnu vrstvu',
  ),
};
export function toolTooltip(
  tool: string,
  locale: ImageLocale,
): { text: string; fallback: boolean } {
  const entry = TOOL_TOOLTIPS[tool];
  if (!entry) return { text: tool, fallback: true };
  return { text: entry[locale] ?? entry.en, fallback: !entry[locale] };
}

/** RTL mirroring plan: which chrome regions flip, which never do. */
export function rtlPlan(enabled: boolean) {
  return {
    direction: enabled ? ('rtl' as const) : ('ltr' as const),
    mirrored: enabled ? ['toolbar', 'layers-panel', 'options-bar', 'section-panels', 'menus'] : [],
    neverMirrored: ['canvas-pixels', 'rulers-origin', 'colour-wheels', 'timeline-playhead'],
    note: enabled
      ? 'Chrome mirrors; canvas content, ruler origin and media timelines keep physical orientation.'
      : 'Left-to-right chrome; type layers can still be set right-to-left per layer.',
  };
}

/* ---------------- §26 format registry ---------------- */

export type FormatStatus = 'full' | 'partial' | 'status-only' | 'unsupported';
export interface FormatEntry {
  id: string;
  extensions: string[];
  name: string;
  read: FormatStatus;
  write: FormatStatus;
  notes: string;
}
export const F = (
  id: string,
  extensions: string[],
  name: string,
  read: FormatStatus,
  write: FormatStatus,
  notes: string,
): FormatEntry => ({ id, extensions, name, read, write, notes });

export const FORMAT_REGISTRY: FormatEntry[] = [
  F(
    'psd',
    ['psd'],
    'Photoshop PSD',
    'partial',
    'partial',
    'Layers/masks/clipping/styles via ag-psd; ICC profile embedded as image resource 1039 and honoured on open; adjustment/fill/type/shape parameters stored in document, composite maximise-compatibility image written.',
  ),
  F(
    'psb',
    ['psb'],
    'Photoshop PSB (large document)',
    'partial',
    'partial',
    'Layers/composite via ag-psd PSB read/write (documents over 30,000 px either side); ICC resource 1039 embedded/honoured; same fidelity limits as PSD.',
  ),
  F(
    'tiff',
    ['tif', 'tiff'],
    'TIFF',
    'partial',
    'partial',
    'Flattened 8/16-bit integer and 32-bit float + alpha; ICC tag 34675 embedded/honoured (classic + BigTIFF); layered/CMYK/Lab/spot and compression choice remain.',
  ),
  F(
    'png',
    ['png'],
    'PNG',
    'full',
    'full',
    '8-bit RGBA + transparency; content-credentials iTXt embed/verify (slice 8). 16-bit/interlace/ICC chunk editing remain.',
  ),
  F(
    'jpeg',
    ['jpg', 'jpeg'],
    'JPEG',
    'full',
    'full',
    'Quality + progressive via sharp; CMYK JPEG and EXIF/XMP editing remain.',
  ),
  F(
    'webp',
    ['webp'],
    'WebP',
    'full',
    'full',
    'Lossy/lossless + alpha via sharp; ICCP profile embedded/honoured.',
  ),
  F(
    'avif',
    ['avif'],
    'AVIF',
    'full',
    'full',
    'Via sharp/libvips; colr/prof ICC embedded/honoured; HDR gain-map write remains.',
  ),
  F(
    'heic',
    ['heic', 'heif'],
    'HEIC/HEIF',
    'partial',
    'unsupported',
    'Decoded server-side via libheif (heif-convert, row 56); missing tool fails plainly. ' +
      'ICC profile embeds/extracts/strips on existing files via the ISOBMFF colr/prof ' +
      'property and is honoured on open/place/stack; encoding new HEIC refuses by name ' +
      '(the provisioned libheif carries no HEVC encoder and ffmpeg has no HEIF muxer), ' +
      'so gain-map authoring remains.',
  ),
  F(
    'jxl',
    ['jxl'],
    'JPEG XL',
    'partial',
    'partial',
    'Decoded server-side via ffmpeg/libjxl (row 56) at 16-bit; missing tool fails plainly. ' +
      'Written server-side via ffmpeg/libjxl from the composite (16-bit for 16/32-bit ' +
      'documents): lossless by default or lossy at a configurable quality/distance, alpha ' +
      'configurable, authored ICC profile embedded in the codestream metadata and honoured ' +
      'on open/place/stack; embed/strip on existing still files re-encodes losslessly, ' +
      'animated/partial codestreams refuse by name, gain-map authoring remains.',
  ),
  F(
    'gif',
    ['gif'],
    'GIF',
    'full',
    'full',
    'Indexed + transparency + animation frames/delays/disposal (slice 10).',
  ),
  F(
    'pdf',
    ['pdf'],
    'PDF',
    'partial',
    'partial',
    'Print PDF with marks + output intent (slice 5); rasterise-on-open and layered Photoshop PDF remain.',
  ),
  F(
    'svg',
    ['svg'],
    'SVG',
    'partial',
    'partial',
    'Shape layers export; placed SVG as smart object via Vector engine.',
  ),
  F(
    'eps',
    ['eps'],
    'EPS',
    'status-only',
    'partial',
    'Vector EPS export exists in Vector panel; raster EPS preview/encoding/halftone remain.',
  ),
  F(
    'dcs',
    ['eps'],
    'DCS 1.0/2.0',
    'unsupported',
    'unsupported',
    'Separation EPS not implemented; use CMYK separations export instead.',
  ),
  F(
    'exr',
    ['exr'],
    'OpenEXR',
    'partial',
    'partial',
    'Scanline half/float/uint channels, none/RLE/ZIPS/ZIP compression read/write server-side with associated alpha and chromaticities to linear sRGB; tiled/deep/PIZ/B44/DWA read via ffmpeg fallback, write of those compressions remains.',
  ),
  F(
    'hdr',
    ['hdr'],
    'Radiance HDR',
    'full',
    'partial',
    'RGBE/XYZE read (RLE + flat, all orientations, PRIMARIES/EXPOSURE honoured) and RGBE write server-side; no alpha channel in the format, export premultiplies over black.',
  ),
  F(
    'cineon',
    ['cin'],
    'Kodak Cineon',
    'partial',
    'partial',
    'Grey, printing-density RGB (linearised, black 95 / white 685) and Rec.709 RGB(A) read server-side at 8/10/12/16-bit, pixel/line/channel interleave, tight and cell packing, both byte orders; >8-bit and density sources land as a float master. Write server-side from the float composite: printing-density RGB (premultiplied over black, no alpha in that form) or Rec.709 RGB(A), 8/10/12/16-bit configurable, 32-bit cell packing.',
  ),
  F(
    'dpx',
    ['dpx'],
    'DPX',
    'partial',
    'partial',
    'SMPTE ST 268 read server-side: 1/8/10/12/16-bit integer and 16/32/64-bit float, packed/filled/RLE, RGB(A)/ABGR/BGR-family, grey and YCbCr (4:4:4/4:2:2/4:2:0) descriptors, multi-element combine, printing-density/log/linear/sRGB/BT.709/BT.2020/PQ/HLG transfer decoding and primaries conversion to linear sRGB; >8-bit, density, linear and HDR sources land as a float master. ADX, ICtCp and composite/depth/user descriptors remain. Write server-side from the float composite: RGB(A) at 8/10/12/16-bit integer (filled method A at 10/12) or 32-bit float, printing-density/sRGB/BT.709/linear transfer configurable.',
  ),
  F(
    'jp2',
    ['jp2', 'j2k', 'jpx', 'jpm'],
    'JPEG 2000',
    'partial',
    'partial',
    'JP2/JPX containers and raw J2K codestream read server-side via ffmpeg (jpeg2000 decoder) to a verified 16-bit intermediate, so sources up to 16-bit land as a 16-bit float master; CMYK, sYCC and authored-ICC RGB convert through Dockflow colour maths from the exact codestream samples, JPM compound containers and JPX compositing layers refuse by name, missing ffmpeg fails plainly. Write server-side from the float composite via ffmpeg/libopenjpeg codestream in a Dockflow-authored container: JP2, JPX or J2K, sRGB/sYCC/CMYK enumerated or Adobe RGB/ProPhoto/Display P3/sRGB with an embedded authored ICC profile (pixels converted, GCR + ink limit configurable for CMYK), capture resolution, 8/16-bit (16-bit for 16/32-bit documents), reversible lossless by default or irreversible lossy at a configurable compression ratio, alpha configurable (premultiplied over black without it; CMYK carries no alpha). JPM compound containers, JPX compositing layers and >16-bit samples remain.',
  ),
  F(
    'raw',
    ['dng', 'cr2', 'nef', 'arw', 'orf', 'rw2'],
    'Camera RAW / DNG',
    'partial',
    'status-only',
    'DNG/TIFF open + XMP sidecars (slice 7); proprietary demosaicing via LibRaw dcraw_emu when installed (row 56), DNG write remains.',
  ),
  F(
    'bmp',
    ['bmp'],
    'BMP',
    'full',
    'full',
    '24/32-bit BI_RGB codec in this slice, alpha preserved at 32-bit.',
  ),
  F(
    'tga',
    ['tga'],
    'Targa',
    'full',
    'full',
    'Uncompressed + RLE true-colour/greyscale with alpha in this slice.',
  ),
  F(
    'ico',
    ['ico'],
    'ICO',
    'full',
    'full',
    'PNG-embedded icon write + read in this slice; BMP-embedded legacy icons read as status.',
  ),
  F(
    'pcx',
    ['pcx'],
    'PCX',
    'full',
    'full',
    'Raw + RLE scanlines read server-side: monochrome, 16-colour planar, indexed (header and 256-colour trailer palettes), greyscale, RGB and RGBA planes at 1/2/4/8 bits per plane. Write server-side: 8-bit RGB/RGBA planes, RLE configurable.',
  ),
  F(
    'pnm',
    ['pbm', 'pgm', 'ppm', 'pam'],
    'Netpbm PBM/PGM/PPM/PAM',
    'full',
    'full',
    'Binary + ASCII variants with alpha (PAM) in this slice.',
  ),
  F(
    'sgi',
    ['sgi', 'rgb', 'rgba', 'bw'],
    'SGI RGB',
    'partial',
    'partial',
    'Verbatim + RLE read server-side at 8/16-bit, grey/grey+alpha/RGB/RGBA; 16-bit lands as a float master. Write server-side from the float composite: RGB/RGBA at 8/16-bit (16-bit for 16/32-bit documents), RLE configurable. Colour-map modes remain.',
  ),
  F(
    'iff',
    ['iff', 'lbm', 'ilbm'],
    'IFF ILBM',
    'partial',
    'partial',
    'ILBM/PBM/ACBM read server-side: planar/chunky indexed, ByteRun1, mask plane and transparent-colour masking, Extra Half-Brite, HAM6/HAM8 and 24/32-plane direct colour. Write server-side: 24/32-plane direct-colour ILBM, ByteRun1 configurable. RGB8/RGBN/DEEP forms remain.',
  ),
  F('wbmp', ['wbmp'], 'WBMP', 'full', 'full', '1-bit wireless bitmap codec in this slice.'),
  F(
    'dicom',
    ['dcm'],
    'DICOM',
    'partial',
    'status-only',
    'Window/level display transform (slice 9); 16-bit file decode remains.',
  ),
  F(
    'fits',
    ['fits', 'fit'],
    'FITS',
    'partial',
    'status-only',
    'Stretch display transforms (slice 9); file decode remains.',
  ),
  F(
    'abr',
    ['abr'],
    'Brush presets (.abr)',
    'status-only',
    'status-only',
    'Brush library is Dockflow-native; Adobe binary .abr pending.',
  ),
  F(
    'asl',
    ['asl'],
    'Layer styles (.asl)',
    'status-only',
    'partial',
    'Styles round-trip inside PSD/document; standalone .asl pending.',
  ),
  F(
    'aco',
    ['aco'],
    'Swatches (.aco)',
    'full',
    'full',
    'Version 1 + 2 RGB swatches with names in this slice.',
  ),
  F(
    'ase',
    ['ase'],
    'Swatch exchange (.ase)',
    'full',
    'full',
    'RGB colour blocks + groups in this slice.',
  ),
  F(
    'grd',
    ['grd'],
    'Gradients (.grd)',
    'status-only',
    'status-only',
    'Gradient presets are Dockflow-native; Adobe binary .grd pending.',
  ),
  F(
    'pat',
    ['pat'],
    'Patterns (.pat)',
    'status-only',
    'status-only',
    'Pattern fill from layers; standalone .pat pending.',
  ),
  F(
    'atn',
    ['atn'],
    'Actions (.atn)',
    'partial',
    'partial',
    'Dockflow container round-trip (slice 11); Adobe binary .atn pending.',
  ),
  F(
    'tpl',
    ['tpl'],
    'Tool presets (.tpl)',
    'status-only',
    'status-only',
    'Tool options persist per tool; standalone .tpl pending.',
  ),
  F(
    'csh',
    ['csh'],
    'Custom shapes (.csh)',
    'status-only',
    'status-only',
    'Shape layers + paths native; standalone .csh pending.',
  ),
  F(
    'kys',
    ['kys'],
    'Keyboard shortcuts (.kys)',
    'full',
    'full',
    'Shortcut-set export/import round-trip (slice 12).',
  ),
  F(
    'xmp',
    ['xmp'],
    'Camera Raw presets (.xmp)',
    'full',
    'full',
    'Sidecar export/import (slice 7).',
  ),
  F(
    'cube',
    ['cube'],
    'Colour lookup (.cube)',
    'full',
    'full',
    '3D LUT parse/serialise/apply in this slice.',
  ),
  F(
    'icc',
    ['icc', 'icm'],
    'ICC profiles',
    'status-only',
    'status-only',
    'Working spaces are matrix profiles (slice 5); binary ICC pending.',
  ),
];

export function formatByExtension(ext: string): FormatEntry | null {
  const e = ext.toLowerCase().replace(/^\./, '');
  return FORMAT_REGISTRY.find((f) => f.extensions.includes(e)) ?? null;
}

/** Magic-byte detection; returns registry id or null. */
export function detectFormat(bytes: Uint8Array): string | null {
  const has = (offset: number, sig: number[]) => sig.every((b, i) => bytes[offset + i] === b);
  const ascii = (offset: number, text: string) =>
    [...text].every((c, i) => bytes[offset + i] === c.charCodeAt(0));
  if (ascii(0, '8BPS')) return bytes[5] === 2 ? 'psb' : 'psd'; // version is uint16 BE at offset 4
  if (has(0, [0x89, 0x50, 0x4e, 0x47])) return 'png';
  if (has(0, [0xff, 0xd8, 0xff])) return 'jpeg';
  if (ascii(0, 'GIF8')) return 'gif';
  if (ascii(0, 'RIFF') && ascii(8, 'WEBP')) return 'webp';
  if (ascii(4, 'ftyp') && (ascii(8, 'avif') || ascii(8, 'avis'))) return 'avif';
  if (ascii(4, 'ftyp') && (ascii(8, 'heic') || ascii(8, 'heix') || ascii(8, 'mif1'))) return 'heic';
  if (has(0, [0xff, 0x0a]) || ascii(0, '\x00\x00\x00\x0cJXL ')) return 'jxl';
  if (ascii(0, 'II*\x00') || ascii(0, 'MM\x00*')) return 'tiff';
  if (ascii(0, '%PDF')) return 'pdf';
  if (ascii(0, 'BM')) return 'bmp';
  if (has(0, [0x00, 0x00, 0x01, 0x00])) return 'ico';
  if (
    ascii(0, 'P1') ||
    ascii(0, 'P2') ||
    ascii(0, 'P3') ||
    ascii(0, 'P4') ||
    ascii(0, 'P5') ||
    ascii(0, 'P6') ||
    ascii(0, 'P7')
  )
    return 'pnm';
  if (has(0, [0x00, 0x00, 0x00, 0x0c, 0x6a, 0x50, 0x20, 0x20, 0x0d, 0x0a, 0x87, 0x0a]))
    return 'jp2';
  if (has(0, [0xff, 0x4f, 0xff, 0x51])) return 'jp2'; // raw J2K codestream
  if (has(0, [0x80, 0x2a, 0x5f, 0xd7]) || has(0, [0xd7, 0x5f, 0x2a, 0x80])) return 'cineon';
  if (ascii(0, 'SDPX') || ascii(0, 'XPDS')) return 'dpx';
  if (has(0, [0x0a]) && [0, 2, 3, 5].includes(bytes[1] ?? 0)) return 'pcx';
  if (has(0, [0x01, 0xda])) return 'sgi';
  if (
    ascii(0, 'FORM') &&
    (ascii(8, 'ILBM') ||
      ascii(8, 'PBM ') ||
      ascii(8, 'ACBM') ||
      ascii(8, 'RGB8') ||
      ascii(8, 'RGBN') ||
      ascii(8, 'DEEP') ||
      ascii(8, 'TVPP'))
  )
    return 'iff';
  if (ascii(128, 'DICM')) return 'dicom';
  if (ascii(0, 'SIMPLE  =')) return 'fits';
  if (has(0, [0x76, 0x2f, 0x31, 0x01])) return 'exr';
  if (ascii(0, '#?RADIANCE') || ascii(0, '#?RGBE')) return 'hdr';
  if (ascii(0, 'ASEF')) return 'ase';
  const head = new TextDecoder().decode(bytes.slice(0, 512)).trimStart();
  if (head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'))) return 'svg';
  if (head.startsWith('%!PS')) return 'eps';
  if (/^TITLE\b/m.test(head) || /^LUT_3D_SIZE\b/m.test(head)) return 'cube';
  return null;
}

/* ---------------- pixel codecs (RGBA in/out) ---------------- */

export interface RawImage {
  width: number;
  height: number;
  data: Uint8Array;
}

export function encodeBmp(img: RawImage, withAlpha = true): Uint8Array {
  const bpp = withAlpha ? 32 : 24;
  const rowBytes = Math.ceil((img.width * bpp) / 32) * 4;
  const pixelBytes = rowBytes * img.height;
  const out = new Uint8Array(54 + pixelBytes);
  const v = new DataView(out.buffer);
  out.set([0x42, 0x4d], 0);
  v.setUint32(2, out.length, true);
  v.setUint32(10, 54, true);
  v.setUint32(14, 40, true);
  v.setInt32(18, img.width, true);
  v.setInt32(22, img.height, true); // bottom-up
  v.setUint16(26, 1, true);
  v.setUint16(28, bpp, true);
  v.setUint32(34, pixelBytes, true);
  const bytesPerPx = bpp / 8;
  for (let y = 0; y < img.height; y++) {
    const srcY = img.height - 1 - y;
    for (let x = 0; x < img.width; x++) {
      const s = (srcY * img.width + x) * 4;
      const d = 54 + y * rowBytes + x * bytesPerPx;
      out[d] = img.data[s + 2] ?? 0;
      out[d + 1] = img.data[s + 1] ?? 0;
      out[d + 2] = img.data[s] ?? 0;
      if (withAlpha) out[d + 3] = img.data[s + 3] ?? 0;
    }
  }
  return out;
}

export function decodeBmp(bytes: Uint8Array): RawImage {
  if (bytes[0] !== 0x42 || bytes[1] !== 0x4d) throw new Error('Not a BMP file');
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const offset = v.getUint32(10, true);
  const width = v.getInt32(18, true);
  const rawHeight = v.getInt32(22, true);
  const bpp = v.getUint16(28, true);
  const compression = v.getUint32(30, true);
  if (compression !== 0 || (bpp !== 24 && bpp !== 32)) {
    throw new Error(`Unsupported BMP (bpp ${bpp}, compression ${compression})`);
  }
  const height = Math.abs(rawHeight);
  const topDown = rawHeight < 0;
  const rowBytes = Math.ceil((width * bpp) / 32) * 4;
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const srcY = topDown ? y : height - 1 - y;
    for (let x = 0; x < width; x++) {
      const s = offset + srcY * rowBytes + x * (bpp / 8);
      const d = (y * width + x) * 4;
      data[d] = bytes[s + 2] ?? 0;
      data[d + 1] = bytes[s + 1] ?? 0;
      data[d + 2] = bytes[s] ?? 0;
      data[d + 3] = bpp === 32 ? (bytes[s + 3] ?? 0) : 255;
    }
  }
  return { width, height, data };
}

export function encodeTga(img: RawImage, rle = true): Uint8Array {
  const header = new Uint8Array(18);
  header[2] = rle ? 10 : 2;
  const hv = new DataView(header.buffer);
  hv.setUint16(12, img.width, true);
  hv.setUint16(14, img.height, true);
  header[16] = 32;
  header[17] = 0x28; // top-left origin + 8 alpha bits
  const px = (i: number) => [
    img.data[i + 2] ?? 0,
    img.data[i + 1] ?? 0,
    img.data[i] ?? 0,
    img.data[i + 3] ?? 0,
  ];
  const body: number[] = [];
  const total = img.width * img.height;
  if (!rle) {
    for (let i = 0; i < total; i++) body.push(...px(i * 4));
  } else {
    let i = 0;
    while (i < total) {
      const same = (a: number, b: number) =>
        img.data[a * 4] === img.data[b * 4] &&
        img.data[a * 4 + 1] === img.data[b * 4 + 1] &&
        img.data[a * 4 + 2] === img.data[b * 4 + 2] &&
        img.data[a * 4 + 3] === img.data[b * 4 + 3];
      let run = 1;
      while (i + run < total && run < 128 && same(i, i + run)) run++;
      if (run > 1) {
        body.push(0x80 | (run - 1), ...px(i * 4));
        i += run;
      } else {
        let raw = 1;
        while (i + raw < total && raw < 128 && !(i + raw + 1 < total && same(i + raw, i + raw + 1)))
          raw++;
        body.push(raw - 1);
        for (let k = 0; k < raw; k++) body.push(...px((i + k) * 4));
        i += raw;
      }
    }
  }
  const out = new Uint8Array(18 + body.length);
  out.set(header, 0);
  out.set(body, 18);
  return out;
}
