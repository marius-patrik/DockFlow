/**
 * Canonical file-type registry core (#1818): advertised equals
 * openable. Document/image/illustrator sets live here so lib,
 * plugins and the client share one definition; the client registry
 * (packages/client/src/lib/file-types.ts) adds the music/video sets
 * derived from their catalogues. The gate test pins
 * DOCUMENT_FILE_EXTENSIONS to the readable formats in the document
 * format catalogue — a format advertised readable must open, and a
 * format that cannot open says read:'none' there instead.
 */

export type FileRoutePanel = 'document' | 'illustrator' | 'editor';

/** Document extensions that actually open (readable catalogue set). */
export const DOCUMENT_FILE_EXTENSIONS: readonly string[] = [
  'docx',
  'docm',
  'dotx',
  'dotm',
  'odt',
  'pdf',
  'html',
  'htm',
  'txt',
  'md',
  'markdown',
  'tex',
  'typ',
];

/** Raster image extensions the Image panel and previews advertise.
 * SVG is vector artwork and routes to Illustrator, not here. */
export const IMAGE_EXTENSIONS: readonly string[] = [
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp',
  'bmp',
  'ico',
  'avif',
  'tif',
  'tiff',
];

/** Vector artwork extensions routing to the Illustrator panel
 * (.agents/requirements/illustrator.md behaviour contract). */
export const ILLUSTRATOR_EXTENSIONS: readonly string[] = [
  'ai',
  'ait',
  'svg',
  'svgz',
  'eps',
  'dxf',
  'dwg',
];

export function fileExtension(pathOrName: string): string {
  const base = pathOrName.split('/').pop() ?? pathOrName;
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : '';
}

/** Which panel an explorer open routes to. Unknown/text/code goes to
 * the editor, which is also where de-advertised formats (xml, rtf)
 * open as source. */
export function routeForPath(path: string): FileRoutePanel {
  const ext = fileExtension(path);
  if (DOCUMENT_FILE_EXTENSIONS.includes(ext)) return 'document';
  if (ILLUSTRATOR_EXTENSIONS.includes(ext)) return 'illustrator';
  return 'editor';
}
