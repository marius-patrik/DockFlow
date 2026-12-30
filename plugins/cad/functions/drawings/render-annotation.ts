import type { CadDrawingAnnotation } from '../../cad-types';
import { arrow } from './arrow';
import { DRAWING_GDT_SYMBOLS, type DrawingPrimitive, type Vec2 } from './drawing-types';
import { substituteProperties } from './substitute-properties';
import type { ViewTransform } from './view-context';

export function renderAnnotation(
  annotation: CadDrawingAnnotation,
  transform: ViewTransform | null,
  properties: Record<string, string>,
): DrawingPrimitive[] {
  const primitives: DrawingPrimitive[] = [];
  const at = annotation.position;
  const anchor =
    annotation.anchor && transform ? transform.projectToSheet(annotation.anchor) : null;
  const leader = (to: Vec2) => {
    if (!anchor) return;
    primitives.push(
      { kind: 'line', layer: 'ANNOTATION', a: anchor, b: to, widthMm: 0.25 },
      arrow(anchor, [anchor[0] - to[0], anchor[1] - to[1]], 'ANNOTATION'),
    );
  };
  switch (annotation.kind) {
    case 'gdt': {
      const symbol = DRAWING_GDT_SYMBOLS[annotation.symbol ?? ''] ?? annotation.symbol ?? '⌖';
      const cells = [
        symbol,
        `${annotation.modifiers?.includes('diameter') ? '⌀' : ''}${(annotation.toleranceMm ?? 0).toFixed(2)}${annotation.modifiers
          ?.filter((m) => m !== 'diameter')
          .map((m) => ` (${m})`)
          .join('')}`,
        ...(annotation.datums ?? []),
      ];
      let x = at[0];
      leader([at[0], at[1] + 3.5]);
      for (const cell of cells) {
        const width = Math.max(8, cell.length * 2.2 + 3);
        primitives.push(
          {
            kind: 'polyline',
            layer: 'ANNOTATION',
            points: [
              [x, at[1]],
              [x + width, at[1]],
              [x + width, at[1] + 7],
              [x, at[1] + 7],
            ],
            closed: true,
            widthMm: 0.35,
          },
          {
            kind: 'text',
            layer: 'ANNOTATION',
            at: [x + width / 2, at[1] + 2.2],
            text: cell,
            sizeMm: 3.2,
            anchor: 'middle',
          },
        );
        x += width;
      }
      break;
    }
    case 'datum': {
      leader([at[0] + 4, at[1]]);
      primitives.push(
        {
          kind: 'polygon',
          layer: 'ANNOTATION',
          points: [
            [at[0], at[1]],
            [at[0] + 4, at[1] - 2],
            [at[0] + 4, at[1] + 2],
          ],
          fill: 'black',
        },
        {
          kind: 'polyline',
          layer: 'ANNOTATION',
          points: [
            [at[0] + 4, at[1] - 3.5],
            [at[0] + 11, at[1] - 3.5],
            [at[0] + 11, at[1] + 3.5],
            [at[0] + 4, at[1] + 3.5],
          ],
          closed: true,
          widthMm: 0.35,
        },
        {
          kind: 'text',
          layer: 'ANNOTATION',
          at: [at[0] + 7.5, at[1] - 1.2],
          text: annotation.datumLetter ?? 'A',
          sizeMm: 3.5,
          anchor: 'middle',
        },
      );
      break;
    }
    case 'surface-texture': {
      leader(at);
      primitives.push(
        {
          kind: 'polyline',
          layer: 'ANNOTATION',
          points: [
            [at[0] - 4, at[1] + 6],
            [at[0], at[1]],
            [at[0] + 7, at[1] + 9],
          ],
          widthMm: 0.35,
        },
        {
          kind: 'line',
          layer: 'ANNOTATION',
          a: [at[0] - 4, at[1] + 6],
          b: [at[0] + 10, at[1] + 6],
          widthMm: 0.25,
        },
        {
          kind: 'text',
          layer: 'ANNOTATION',
          at: [at[0] + 1, at[1] + 7],
          text: `Ra ${(annotation.raMicrometers ?? 3.2).toFixed(1)}${annotation.lay ? ` ${annotation.lay}` : ''}${annotation.cutoffMm ? ` λc ${annotation.cutoffMm}` : ''}`,
          sizeMm: 3,
        },
      );
      break;
    }
    case 'weld': {
      const symbols: Record<string, string> = {
        fillet: '△',
        groove: '∨',
        spot: '○',
        plug: '⊓',
        seam: '⌒',
      };
      leader(at);
      primitives.push(
        { kind: 'line', layer: 'ANNOTATION', a: at, b: [at[0] + 34, at[1]], widthMm: 0.35 },
        {
          kind: 'text',
          layer: 'ANNOTATION',
          at: [at[0] + 2, at[1] + 2],
          text: `${symbols[annotation.weldType ?? 'fillet']} ${annotation.weldSizeMm ?? ''}${annotation.weldLengthMm ? `×${annotation.weldLengthMm}` : ''} ${annotation.text ?? ''}`.trim(),
          sizeMm: 3.2,
        },
      );
      if (annotation.tailNote)
        primitives.push({
          kind: 'text',
          layer: 'ANNOTATION',
          at: [at[0] + 36, at[1] - 1],
          text: annotation.tailNote,
          sizeMm: 3,
        });
      break;
    }
    case 'balloon': {
      leader(at);
      primitives.push(
        { kind: 'circle', layer: 'ANNOTATION', centre: at, radiusMm: 5 },
        {
          kind: 'text',
          layer: 'ANNOTATION',
          at: [at[0], at[1] - 1.4],
          text: String(annotation.bomItem ?? '?'),
          sizeMm: 4,
          anchor: 'middle',
        },
      );
      break;
    }
    case 'leader': {
      leader(at);
      primitives.push({
        kind: 'text',
        layer: 'ANNOTATION',
        at: [at[0] + 2, at[1] - 1],
        text: substituteProperties(annotation.text ?? '', properties),
        sizeMm: 3.2,
      });
      break;
    }
    case 'note': {
      const lines = substituteProperties(annotation.text ?? '', properties).split('\n');
      lines.forEach((line, index) => {
        primitives.push({
          kind: 'text',
          layer: 'ANNOTATION',
          at: [at[0], at[1] - index * 4.5],
          text: line,
          sizeMm: 3.2,
        });
      });
      break;
    }
    case 'revision-cloud': {
      const points = annotation.cloudPoints ?? [];
      if (points.length >= 2) {
        const cloud: Vec2[] = [];
        for (let i = 0; i < points.length; i++) {
          const a = points[i]!;
          const b = points[(i + 1) % points.length]!;
          const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
          const bumps = Math.max(1, Math.round(length / 8));
          for (let bump = 0; bump < bumps; bump++) {
            const t0 = bump / bumps;
            const t1 = (bump + 0.5) / bumps;
            const mid: Vec2 = [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1];
            const normal: Vec2 = [-(b[1] - a[1]) / (length || 1), (b[0] - a[0]) / (length || 1)];
            cloud.push([a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0]);
            cloud.push([mid[0] + normal[0] * 2, mid[1] + normal[1] * 2]);
          }
        }
        primitives.push({
          kind: 'polyline',
          layer: 'REVISION',
          points: cloud,
          closed: true,
          widthMm: 0.4,
        });
        const tagAt = points[0]!;
        primitives.push(
          {
            kind: 'polyline',
            layer: 'REVISION',
            points: [
              [tagAt[0], tagAt[1] + 10],
              [tagAt[0] - 4, tagAt[1] + 3],
              [tagAt[0] + 4, tagAt[1] + 3],
            ],
            closed: true,
            widthMm: 0.4,
          },
          {
            kind: 'text',
            layer: 'REVISION',
            at: [tagAt[0], tagAt[1] + 4.5],
            text: annotation.deltaTag ?? '1',
            sizeMm: 3,
            anchor: 'middle',
          },
        );
      }
      break;
    }
  }
  return primitives;
}
