import type { SmartArtNode } from '@dockflow/lib/slide/slide-illustrations/part-01';
import { smartArtLayout } from '@dockflow/lib/slide/slide-illustrations/smart-art-layout';

/** Node geometry per category; pure so canvas, PPTX and tests agree. */
export function smartArtNodes(layoutId: string, items: string[]): SmartArtNode[] {
  const layout = smartArtLayout(layoutId);
  const texts = (items.length ? items : (layout?.defaultItems ?? ['Item'])).slice(0, 12);
  const n = texts.length;
  const node = (
    text: string,
    x: number,
    y: number,
    w: number,
    h: number,
    geometry: string,
    accent: number,
  ): SmartArtNode => ({ text, x, y, w, h, geometry, accent });
  switch (layout?.category ?? 'list') {
    case 'process': {
      const w = 0.94 / n;
      return texts.map((t, i) =>
        node(
          t,
          0.03 + i * w,
          0.32,
          w - 0.02,
          0.36,
          layoutId.includes('chevron') ? 'chevron' : 'roundRect',
          i,
        ),
      );
    }
    case 'cycle': {
      return texts.map((t, i) => {
        const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
        return node(
          t,
          0.5 + 0.36 * Math.cos(angle) - 0.11,
          0.5 + 0.36 * Math.sin(angle) - 0.09,
          0.22,
          0.18,
          'ellipse',
          i,
        );
      });
    }
    case 'hierarchy': {
      const rest = Math.max(1, n - 1);
      return texts.map((t, i) =>
        i === 0
          ? node(t, 0.36, 0.04, 0.28, 0.2, 'roundRect', 0)
          : node(t, 0.03 + ((i - 1) * 0.94) / rest, 0.62, 0.94 / rest - 0.02, 0.24, 'roundRect', i),
      );
    }
    case 'relationship': {
      return texts.map((t, i) => {
        if (i === 0) return node(t, 0.39, 0.38, 0.22, 0.24, 'ellipse', 0);
        const angle = ((i - 1) / Math.max(1, n - 1)) * Math.PI * 2 - Math.PI / 2;
        return node(
          t,
          0.5 + 0.38 * Math.cos(angle) - 0.1,
          0.5 + 0.38 * Math.sin(angle) - 0.08,
          0.2,
          0.16,
          'roundRect',
          i,
        );
      });
    }
    case 'matrix': {
      const cols = Math.ceil(Math.sqrt(n));
      const rows = Math.ceil(n / cols);
      return texts.map((t, i) =>
        node(
          t,
          0.03 + (i % cols) * (0.94 / cols),
          0.04 + Math.floor(i / cols) * (0.92 / rows),
          0.94 / cols - 0.02,
          0.92 / rows - 0.03,
          'roundRect',
          i,
        ),
      );
    }
    case 'pyramid': {
      const inverted = layoutId.includes('inverted');
      return texts.map((t, i) => {
        const frac = inverted ? 1 - i / n : (i + 1) / n;
        const w = 0.25 + 0.7 * frac;
        return node(t, 0.5 - w / 2, 0.04 + (i * 0.92) / n, w, 0.92 / n - 0.02, 'trapezoid', i);
      });
    }
    case 'picture': {
      const w = 0.94 / n;
      return texts.map((t, i) => node(t, 0.03 + i * w, 0.18, w - 0.02, 0.64, 'roundRect', i));
    }
    default: {
      return texts.map((t, i) =>
        node(t, 0.06, 0.04 + (i * 0.92) / n, 0.88, 0.92 / n - 0.03, 'roundRect', i),
      );
    }
  }
}
