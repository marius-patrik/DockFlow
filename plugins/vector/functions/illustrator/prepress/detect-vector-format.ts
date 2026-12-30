import type { VectorFormat } from './prepress-types';

/** Detect a vector file format by content first, extension second (§1). */
export function detectVectorFormat(
  head: Uint8Array | string,
  filename = '',
): { format: VectorFormat; detail: string } {
  const bytes =
    typeof head === 'string' ? new TextEncoder().encode(head.slice(0, 4096)) : head.slice(0, 4096);
  const text = new TextDecoder('latin1').decode(bytes);
  if (text.startsWith('%PDF-')) {
    const ai = /Adobe Illustrator|AIPrivateData|dockflow-document/i.test(text);
    return { format: ai ? 'ai' : 'pdf', detail: ai ? 'PDF-based AI' : 'PDF document' };
  }
  if (text.startsWith('%!PS-Adobe')) {
    const ai = /Creator: Adobe Illustrator/i.test(text);
    return {
      format: ai ? 'ai' : 'eps',
      detail: ai ? 'legacy EPS-based AI' : 'Encapsulated PostScript',
    };
  }
  if (bytes[0] === 0x1f && bytes[1] === 0x8b)
    return { format: 'svgz', detail: 'gzip-compressed SVG (assumed)' };
  if (/^\s*(<\?xml|<svg|<!DOCTYPE svg)/i.test(text)) return { format: 'svg', detail: 'SVG' };
  if (/^\s*0\s*\nSECTION/.test(text) || text.includes('\nENTITIES'))
    return { format: 'dxf', detail: 'DXF (ASCII)' };
  if (/^AC10\d\d/.test(text))
    return { format: 'dwg', detail: 'DWG (binary, read status documented)' };
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return { format: 'png', detail: 'PNG raster' };
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return { format: 'jpeg', detail: 'JPEG raster' };
  const ext = filename.toLowerCase().split('.').pop() ?? '';
  const byExt: Record<string, VectorFormat> = {
    ai: 'ai',
    ait: 'ai',
    pdf: 'pdf',
    eps: 'eps',
    svg: 'svg',
    svgz: 'svgz',
    dxf: 'dxf',
    dwg: 'dwg',
    png: 'png',
    jpg: 'jpeg',
    jpeg: 'jpeg',
  };
  return { format: byExt[ext] ?? 'unknown', detail: 'detected by extension only' };
}
