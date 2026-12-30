import { formatEntry } from './format-entry';
import type { FormatEntry } from './format-fidelity';

/** Content sniffing wins over the file name: magic bytes first. */
export function detectFormat(
  bytes: Uint8Array,
  fileName = '',
): { format: string; via: 'magic' | 'extension' | 'unknown'; entry: FormatEntry | null } {
  const head = new TextDecoder('latin1').decode(bytes.slice(0, 512));
  const magic: [string, boolean][] = [
    ['pdf', head.startsWith('%PDF-')],
    ['eps', head.startsWith('%!PS')],
    ['png', bytes[0] === 0x89 && bytes[1] === 0x50],
    ['jpeg', bytes[0] === 0xff && bytes[1] === 0xd8],
    ['gif', head.startsWith('GIF8')],
    ['webp', head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP'],
    ['tiff', head.startsWith('II*\0') || head.startsWith('MM\0*')],
    ['psd', head.startsWith('8BPS')],
    ['bmp', head.startsWith('BM')],
    [
      'tga',
      bytes.length >= 26 &&
        new TextDecoder('latin1').decode(bytes.slice(-18)) === 'TRUEVISION-XFILE.\0',
    ],
    ['svgz', bytes[0] === 0x1f && bytes[1] === 0x8b],
    ['dwg', /^AC10\d\d/.test(head)],
    ['dxf', /(^|\n)\s*SECTION\s*\n/.test(head) || head.includes('AutoCAD Binary DXF')],
    ['svg', /<svg[\s>]/.test(head)],
    ['fxg', /<fxg[\s>]|xmlns[^>]*fxg/.test(head)],
  ];
  for (const [format, hit] of magic) {
    if (hit) return { format, via: 'magic', entry: formatEntry(format) };
  }
  const ext = fileName.split('.').pop() ?? '';
  const entry = formatEntry(ext);
  if (entry) return { format: entry.id, via: 'extension', entry };
  return { format: 'unknown', via: 'unknown', entry: null };
}
