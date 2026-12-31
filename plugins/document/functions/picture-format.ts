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

export interface PictureInsertValidation {
  ok: boolean;
  format: PictureFormatInfo | null;
  error: string | null;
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

export const CROP_ASPECT_PRESETS: { id: string; label: string; ratio: number | null }[] = [
  { id: 'free', label: 'Free', ratio: null },
  { id: '1-1', label: '1:1', ratio: 1 },
  { id: '4-3', label: '4:3', ratio: 4 / 3 },
  { id: '3-2', label: '3:2', ratio: 3 / 2 },
  { id: '16-9', label: '16:9', ratio: 16 / 9 },
];

export const COMPRESS_PPI_PRESETS = [96, 150, 220, 330];
export { altTextFromFilename } from './alt-text-from-filename';
export { cropForAspect } from './crop-for-aspect';
export { defaultPictureFormat } from './default-picture-format';
export { normalizePictureFormat } from './normalize-picture-format';
export { pictureCssStyle } from './picture-css-style';
export { resetPictureFormat } from './reset-picture-format';
export { resizePicture } from './resize-picture';
