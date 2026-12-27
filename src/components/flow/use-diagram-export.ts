import type { RefObject } from 'react';
import { toast } from '@/components/ui/toast';
import { writeClipboardText } from '@/lib/clipboard';
import { themeColorHex } from '@/lib/theme';
import type { DiagramItem } from './diagram-item';

/** SVG/PNG export + copy-code for the current diagram. Export renders
 * fresh from the current code (flushing pending visual edits first)
 * instead of reusing a possibly stale preview SVG. */
export function useDiagramExport(options: {
  current: DiagramItem | null;
  svg: string;
  visualFlushRef: RefObject<(() => void) | null>;
  latestCodeRef: RefObject<string>;
  renderMermaidSvg: (source: string, idSuffix: string) => Promise<string>;
}) {
  const { current, svg, visualFlushRef, latestCodeRef, renderMermaidSvg } = options;

  const download = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  // Export renders fresh from the current code (flushing pending visual
  // edits first) instead of reusing a possibly stale preview SVG.
  const freshSvg = async (): Promise<string | null> => {
    visualFlushRef.current?.();
    try {
      return await renderMermaidSvg(latestCodeRef.current, `export-${Date.now()}`);
    } catch {
      return svg || null;
    }
  };

  const exportSvg = async () => {
    if (!current) return;
    const fresh = await freshSvg();
    if (!fresh) return;
    download(new Blob([fresh], { type: 'image/svg+xml' }), `${current.name}.svg`);
  };

  const exportPng = async () => {
    if (!current) return;
    const fresh = await freshSvg();
    if (!fresh) return;
    const url = URL.createObjectURL(new Blob([fresh], { type: 'image/svg+xml' }));
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth * 2;
      canvas.height = image.naturalHeight * 2;
      const context = canvas.getContext('2d');
      if (!context) return;
      context.fillStyle = themeColorHex('--background', '#111113');
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => {
        if (blob) download(blob, `${current.name}.png`);
        else toast.add({ title: 'PNG export failed' });
      }, 'image/png');
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      toast.add({ title: 'PNG export failed', description: 'Could not rasterise the SVG.' });
    };
    image.src = url;
  };

  const copyCode = () => {
    if (!current) return;
    visualFlushRef.current?.();
    void writeClipboardText(latestCodeRef.current || current.code, { source: 'Diagram code' });
    toast.add({ title: 'Code copied' });
  };

  // Omnibar: diagram search; selecting opens the diagram.
  return { exportSvg, exportPng, copyCode };
}
