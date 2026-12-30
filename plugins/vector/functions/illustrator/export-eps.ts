import { evaluateDocument } from './evaluate';
import { num } from './formats-num';
import { rgb01 } from './formats-rgb01';
import { nodeSubpaths, type Subpath, type VectorDocument } from './model';
import { paintBaseColor } from './paint-base-color';
import { type PrintSettings, printerMarks } from './prepress';
import { cmykForVectorExport, type VectorBlackExport } from './resolve-vector-black-export';

function subpathPs(sp: Subpath, flipY: (y: number) => number): string[] {
  const lines: string[] = [];
  const anchors = sp.anchors;
  const firstAnchor = anchors[0];
  if (!firstAnchor) return lines;
  lines.push(`${num(firstAnchor.point.x)} ${num(flipY(firstAnchor.point.y))} moveto`);
  const count = sp.closed ? anchors.length : anchors.length - 1;
  for (let i = 0; i < count; i++) {
    const from = anchors[i];
    const to = anchors[(i + 1) % anchors.length];
    if (from === undefined || to === undefined) continue;
    if (from.outHandle || to.inHandle) {
      const c1 = from.outHandle ?? from.point;
      const c2 = to.inHandle ?? to.point;
      lines.push(
        `${num(c1.x)} ${num(flipY(c1.y))} ${num(c2.x)} ${num(flipY(c2.y))} ${num(to.point.x)} ${num(flipY(to.point.y))} curveto`,
      );
    } else {
      lines.push(`${num(to.point.x)} ${num(flipY(to.point.y))} lineto`);
    }
  }
  if (sp.closed) lines.push('closepath');
  return lines;
}

/** EPS write (§26): DSC header, bounding box incl. bleed/marks, CMYK in
 * CMYK documents, spot colours declared as custom colours, transparency
 * flattened (EPS has no live transparency — stated in the header). */
export function exportEps(
  doc: VectorDocument,
  options: {
    artboardIndex?: number | undefined;
    marks?: PrintSettings['marks'] | undefined;
    markOffset?: number | undefined;
    blackExport?: VectorBlackExport | undefined;
  } = {},
): string {
  const board = doc.artboards[options.artboardIndex ?? 0] ??
    doc.artboards[0] ?? {
      id: 'artboard-1',
      name: 'Artboard 1',
      x: 0,
      y: 0,
      width: 800,
      height: 600,
    };
  const bleed = doc.bleed;
  const markSpace = options.marks?.trim || options.marks?.registration ? 72 : 0;
  const width = board.width + bleed.left + bleed.right + markSpace * 2;
  const height = board.height + bleed.top + bleed.bottom + markSpace * 2;
  const originX = board.x - bleed.left - markSpace;
  const originY = board.y - bleed.top - markSpace;
  const flipY = (y: number) => height - (y - originY);
  const spotNames = doc.swatches.filter((s) => s.kind === 'spot').map((s) => s.name);
  const lines: string[] = [
    '%!PS-Adobe-3.0 EPSF-3.0',
    `%%Creator: Dockflow Vector`,
    `%%Title: ${doc.name}`,
    `%%BoundingBox: 0 0 ${Math.ceil(width)} ${Math.ceil(height)}`,
    `%%DocumentData: Clean7Bit`,
    ...(spotNames.length
      ? [`%%DocumentCustomColors: ${spotNames.map((n) => `(${n})`).join(' ')}`]
      : []),
    '%%EndComments',
    '% Transparency flattened for EPS (no live transparency in PostScript)',
    'gsave',
    `${num(-originX)} ${num(-originY)} translate`,
  ];
  const setColor = (color: string) => {
    if (doc.colorMode === 'cmyk') {
      const cmyk = cmykForVectorExport(color, options.blackExport ?? 'accurate');
      lines.push(
        `${num(cmyk.c / 100)} ${num(cmyk.m / 100)} ${num(cmyk.y / 100)} ${num(cmyk.k / 100)} setcmykcolor`,
      );
    } else {
      const [r, g, b] = rgb01(color);
      lines.push(`${num(r)} ${num(g)} ${num(b)} setrgbcolor`);
    }
  };
  for (const entry of evaluateDocument(doc, { forPrint: true })) {
    const node = entry.node;
    if (!node.visible) continue;
    if (node.kind === 'text') {
      const fill = node.appearance.items.find((i) => i.kind === 'fill' && i.visible);
      const color = fill ? paintBaseColor(fill.paint, doc.swatches) : null;
      if (color) setColor(color);
      lines.push(`/Helvetica findfont ${num(node.fontSize)} scalefont setfont`);
      const escaped = node.text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
      lines.push(`${num(node.x)} ${num(flipY(node.y))} moveto (${escaped}) show`);
      continue;
    }
    for (const item of [...node.appearance.items].reverse()) {
      if (!item.visible || item.paint.type === 'none') continue;
      const color = paintBaseColor(item.paint, doc.swatches);
      if (!color) continue;
      lines.push('newpath');
      for (const sp of nodeSubpaths(node)) lines.push(...subpathPs(sp, flipY));
      setColor(color);
      if (item.kind === 'fill') {
        lines.push(node.kind === 'path' && node.fillRule === 'evenodd' ? 'eofill' : 'fill');
      } else if (item.stroke) {
        lines.push(`${num(item.stroke.weight)} setlinewidth`);
        lines.push(
          `${item.stroke.cap === 'round' ? 1 : item.stroke.cap === 'projecting' ? 2 : 0} setlinecap`,
        );
        lines.push(
          `${item.stroke.join === 'round' ? 1 : item.stroke.join === 'bevel' ? 2 : 0} setlinejoin`,
        );
        if (item.stroke.dash.length)
          lines.push(
            `[${item.stroke.dash.map(num).join(' ')}] ${num(item.stroke.dashOffset)} setdash`,
          );
        lines.push('stroke');
        if (item.stroke.dash.length) lines.push('[] 0 setdash');
      }
    }
  }
  if (options.marks) {
    const marks = printerMarks(
      { width: board.width, height: board.height },
      { marks: options.marks, markOffset: options.markOffset ?? 18 },
      `${doc.name} · ${board.name}`,
    );
    lines.push('0 setgray 0.25 setlinewidth');
    for (const mark of marks) {
      for (const seg of mark.segments) {
        lines.push(
          `newpath ${num(board.x + seg.x1)} ${num(flipY(board.y + seg.y1))} moveto ${num(board.x + seg.x2)} ${num(flipY(board.y + seg.y2))} lineto stroke`,
        );
      }
      for (const circle of mark.circles) {
        lines.push(
          `newpath ${num(board.x + circle.x)} ${num(flipY(board.y + circle.y))} ${num(circle.r)} 0 360 arc stroke`,
        );
      }
      for (const swatch of mark.swatches) {
        setColor(swatch.color);
        lines.push(
          `${num(board.x + swatch.x)} ${num(flipY(board.y + swatch.y + swatch.size))} ${num(swatch.size)} ${num(swatch.size)} rectfill`,
        );
      }
      if (mark.text) {
        lines.push('0 setgray /Helvetica findfont 8 scalefont setfont');
        lines.push(
          `${num(board.x + mark.text.x)} ${num(flipY(board.y + mark.text.y))} moveto (${mark.text.value.replace(/[()\\]/g, '')}) show`,
        );
      }
    }
  }
  lines.push('grestore', 'showpage', '%%EOF');
  return lines.join('\n');
}
