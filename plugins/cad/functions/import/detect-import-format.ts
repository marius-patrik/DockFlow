import { importFormatByExtension } from './import-format-by-extension';
import { CAD_IMPORT_FORMATS, type CadImportFormat, type CadImportFormatId } from './import-types';

/** Extension first, magic sniff as confirmation/correction. */
export function detectImportFormat(
  fileName: string,
  bytes: Uint8Array,
): { format: CadImportFormat; sniffed: string } | null {
  const head = new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(0, 4096));
  const byExtension = importFormatByExtension(fileName);
  const sniff = (id: CadImportFormatId, note: string) => {
    const format = CAD_IMPORT_FORMATS.find((entry) => entry.id === id);
    return format ? { format, sniffed: note } : null;
  };
  if (/ISO-10303-21|FILE_SCHEMA\s*\(\s*\(\s*'AP2(03|14|42)/.test(head)) {
    return sniff('step', 'STEP header');
  }
  if (/^.{72}S\s*\d+\s*$/m.test(head) && head.includes('START'))
    return sniff('iges', 'IGES start section');
  if (head.startsWith('ply\n') || head.startsWith('ply\r')) return sniff('ply', 'PLY header');
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && byExtension?.id === '3mf') {
    return sniff('3mf', 'ZIP container (3MF)');
  }
  if (/<svg[\s>]/.test(head)) return sniff('svg', 'SVG root element');
  if (/^\s*0\s*\nSECTION/.test(head) || head.includes('\nENTITIES'))
    return sniff('dxf', 'DXF sections');
  if (/^\s*solid\s/.test(head) && head.includes('facet')) return sniff('stl', 'ASCII STL');
  if (byExtension?.id === 'stl' && bytes.length >= 84) {
    const triangles = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(
      80,
      true,
    );
    if (84 + triangles * 50 === bytes.length) return sniff('stl', 'binary STL size check');
  }
  if (/^v\s+-?[\d.]/m.test(head) && /^f\s+\d/m.test(head))
    return sniff('obj', 'OBJ vertices/faces');
  return byExtension ? { format: byExtension, sniffed: 'file extension' } : null;
}
