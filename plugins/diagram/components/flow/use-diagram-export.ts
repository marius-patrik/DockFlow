import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { writeClipboardText } from '@dockflow/lib/clipboard';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useSetting } from '@dockflow/lib/settings';
import { themeColorHex } from '@dockflow/lib/theme';
import { diagramExportBackground } from '@dockflow/plugin-diagram/functions/diagram/diagram-export-background';
import { svgWithBackground } from '@dockflow/plugin-diagram/functions/diagram/svg-with-background';
import type { RefObject } from 'react';
import { toast } from '@/components/ui/toast';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { writeClipboardText } from '@/lib/clipboard';
import { diagramExportBackground } from '@/lib/diagram/diagram-export-background';
import { svgWithBackground } from '@/lib/diagram/svg-with-background';
import { themeColorHex } from '@/lib/theme-color-hex';
import { useSetting } from '@/lib/use-setting';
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
  const exportScale = Number(useSetting<string>('diagram.exportScale')) || 2;
  const exportBackground = useSetting<string>('diagram.exportBackground');
  const backgroundColour = () =>
    diagramExportBackground(exportBackground, themeColorHex('--background', '#111113'));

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
    const painted = svgWithBackground(fresh, backgroundColour());
    download(new Blob([painted], { type: 'image/svg+xml' }), `${current.name}.svg`);
  };

  const exportPng = async () => {
    if (!current) return;
    const fresh = await freshSvg();
    if (!fresh) return;
    const url = URL.createObjectURL(new Blob([fresh], { type: 'image/svg+xml' }));
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth * exportScale;
      canvas.height = image.naturalHeight * exportScale;
      const context = canvas.getContext('2d');
      if (!context) return;
      const colour = backgroundColour();
      if (colour) {
        context.fillStyle = colour;
        context.fillRect(0, 0, canvas.width, canvas.height);
      }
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
    fireAndForget(
      'copy diagram code',
      writeClipboardText(latestCodeRef.current || current.code, { source: 'Diagram code' }),
    );
    toast.add({ title: 'Code copied' });
  };

  // Omnibar: diagram search; selecting opens the diagram.
  return { exportSvg, exportPng, copyCode };
}
