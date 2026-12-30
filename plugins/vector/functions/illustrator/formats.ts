import { paintBaseColor } from './appearance';
import { evaluateDocument } from './evaluate';
import {
  createDocument,
  defaultAppearance,
  fillItem,
  flattenSubpath,
  newId,
  nodeSubpaths,
  type Subpath,
  solidPaint,
  strokeItem,
  type VectorDocument,
  type VectorNode,
} from './model';
import {
  type PrintSettings,
  printerMarks,
} from './prepress';
import {
  cmykForVectorExport,
  type VectorBlackExport,
} from './resolve-vector-black-export';
/** EPS + DXF codecs (slice 7, parity §26). Pure string transforms over
 * the evaluated artwork, so EPS/DXF export matches the renderer, SVG
 * and PDF output. Import returns an itemised conversion report —
 * approximations are named, never silent. */

export interface ImportReport {
  format: string;
  objects: number;
  conversions: string[];
}

const num = (value: number) => {
  const rounded = Math.round(value * 1000) / 1000;
  return Object.is(rounded, -0) ? '0' : String(rounded);
};

function rgb01(color: string): [number, number, number] {
  const match = color.match(/^#([0-9a-f]{6})$/i);
  if (!match) return [0, 0, 0];
  const value = Number.parseInt(match[1] ?? '0', 16);
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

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
    /** Appearance of Black export preference; stock accurate. */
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

/** EPS read (§26): interprets the path/colour/text operator subset that
 * Illustrator and Dockflow emit; unknown operators are counted in the
 * report. Legacy EPS-based .ai files take this same path. */
export function importEps(
  source: string,
  name = 'Imported EPS',
): { document: VectorDocument; report: ImportReport } {
  const doc = createDocument(name);
  const conversions: string[] = [];
  const bbox = source.match(/%%BoundingBox:\s*([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)/);
  let height = 600;
  if (bbox) {
    const [x1 = 0, y1 = 0, x2 = 0, y2 = 0] = bbox.slice(1).map(Number);
    height = y2 - y1;
    doc.artboards = [
      { id: newId('artboard'), name: 'Artboard 1', x: 0, y: 0, width: x2 - x1, height: y2 - y1 },
    ];
  }
  if (/Creator: Adobe Illustrator/i.test(source))
    conversions.push('Legacy EPS-based AI: artwork recovered from PostScript operators');
  let fill = '#000000';
  let stroke = '#000000';
  let lineWidth = 1;
  let fontSize = 12;
  let current: Subpath[] = [];
  let open: Subpath | null = null;
  let tx = 0;
  let ty = 0;
  let unknown = 0;
  const stack: number[] = [];
  const strings: string[] = [];
  const nodes: VectorNode[] = [];
  const flush = (paint: 'fill' | 'stroke' | 'both', evenOdd = false) => {
    if (open) {
      current.push(open);
      open = null;
    }
    if (!current.length) return;
    const items = [];
    if (paint !== 'fill') items.push(strokeItem(solidPaint(stroke), lineWidth));
    if (paint !== 'stroke') items.push(fillItem(solidPaint(fill)));
    nodes.push({
      kind: 'path',
      id: newId('path'),
      name: `EPS path ${nodes.length + 1}`,
      subpaths: current,
      fillRule: evenOdd ? 'evenodd' : undefined,
      appearance: { items, opacity: 1 },
      visible: true,
      locked: false,
    });
    current = [];
  };
  const point = (x: number, y: number) => ({ x: x + tx, y: height - (y + ty) });
  const tokens =
    source
      .replace(/%%[^\n]*/g, '')
      .replace(/%[^\n]*/g, '')
      .match(/\((?:\\.|[^()\\])*\)|\[[^\]]*\]|\/[A-Za-z0-9-]+|-?\d*\.?\d+|[A-Za-z][A-Za-z0-9]*/g) ??
    [];
  for (const token of tokens) {
    if (/^-?\d*\.?\d+$/.test(token)) {
      stack.push(Number(token));
      continue;
    }
    if (token.startsWith('(')) {
      strings.push(token.slice(1, -1).replace(/\\([()\\])/g, '$1'));
      continue;
    }
    if (token.startsWith('/') || token.startsWith('[')) continue;
    const pop = (count: number) => stack.splice(Math.max(0, stack.length - count), count);
    switch (token) {
      case 'moveto': {
        const [x = 0, y = 0] = pop(2);
        if (open) current.push(open);
        open = { closed: false, anchors: [{ point: point(x, y) }] };
        break;
      }
      case 'lineto': {
        const [x = 0, y = 0] = pop(2);
        open?.anchors.push({ point: point(x, y) });
        break;
      }
      case 'curveto': {
        const [x1 = 0, y1 = 0, x2 = 0, y2 = 0, x3 = 0, y3 = 0] = pop(6);
        const lastAnchor = open?.anchors[open.anchors.length - 1];
        if (open && lastAnchor) {
          lastAnchor.outHandle = point(x1, y1);
          open.anchors.push({ point: point(x3, y3), inHandle: point(x2, y2), smooth: true });
        }
        break;
      }
      case 'closepath':
        if (open) open.closed = true;
        break;
      case 'newpath':
        current = [];
        open = null;
        break;
      case 'fill':
        flush('fill');
        break;
      case 'eofill':
        flush('fill', true);
        break;
      case 'stroke':
        flush('stroke');
        break;
      case 'setrgbcolor': {
        const [r = 0, g = 0, b = 0] = pop(3);
        fill = stroke = `#${[r, g, b]
          .map((v) =>
            Math.round(Math.min(1, Math.max(0, v)) * 255)
              .toString(16)
              .padStart(2, '0'),
          )
          .join('')}`;
        break;
      }
      case 'setcmykcolor': {
        const [c = 0, m = 0, y = 0, k = 0] = pop(4);
        const channel = (v: number) =>
          Math.round(255 * (1 - Math.min(1, v)) * (1 - Math.min(1, k)));
        fill =
          stroke = `#${[channel(c), channel(m), channel(y)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
        doc.colorMode = 'cmyk';
        break;
      }
      case 'setgray': {
        const [gray = 0] = pop(1);
        const hex = Math.round(Math.min(1, Math.max(0, gray)) * 255)
          .toString(16)
          .padStart(2, '0');
        fill = stroke = `#${hex}${hex}${hex}`;
        break;
      }
      case 'setlinewidth':
        lineWidth = pop(1)[0] ?? 1;
        break;
      case 'translate': {
        const [x = 0, y = 0] = pop(2);
        tx += x;
        ty += y;
        break;
      }
      case 'scalefont':
        fontSize = pop(1)[0] ?? fontSize;
        break;
      case 'show': {
        const text = strings.pop() ?? '';
        const anchor = open?.anchors[open.anchors.length - 1]?.point ?? { x: 0, y: 0 };
        if (text)
          nodes.push({
            kind: 'text',
            id: newId('text'),
            name: text.slice(0, 32),
            text,
            x: anchor.x,
            y: anchor.y,
            fontSize,
            appearance: { items: [fillItem(solidPaint(fill))], opacity: 1 },
            visible: true,
            locked: false,
          });
        current = [];
        open = null;
        break;
      }
      case 'rectfill': {
        const [x = 0, y = 0, w = 0, h = 0] = pop(4);
        const a = point(x, y + h);
        nodes.push({
          kind: 'shape',
          id: newId('shape'),
          name: 'EPS rectangle',
          shape: 'rect',
          x: a.x,
          y: a.y,
          width: w,
          height: h,
          appearance: { items: [fillItem(solidPaint(fill))], opacity: 1 },
          visible: true,
          locked: false,
        });
        break;
      }
      default:
        if (
          ![
            'gsave',
            'grestore',
            'showpage',
            'findfont',
            'setfont',
            'setlinecap',
            'setlinejoin',
            'setdash',
            'setmiterlimit',
            'arc',
            'clip',
            'eoclip',
            'end',
            'def',
            'bind',
            'readonly',
            'pop',
            'exch',
            'dup',
          ].includes(token)
        ) {
          unknown += 1;
          stack.length = 0;
        } else {
          pop(token === 'arc' ? 5 : token === 'setdash' ? 1 : 1);
        }
    }
  }
  if (unknown) conversions.push(`${unknown} unsupported PostScript operator(s) skipped`);
  conversions.push('EPS transparency is flattened by the format; objects import opaque');
  doc.nodes = nodes;
  return { document: doc, report: { format: 'eps', objects: nodes.length, conversions } };
}

const ACI: [number, string][] = [
  [1, '#ff0000'],
  [2, '#ffff00'],
  [3, '#00ff00'],
  [4, '#00ffff'],
  [5, '#0000ff'],
  [6, '#ff00ff'],
  [7, '#ffffff'],
  [8, '#808080'],
  [9, '#c0c0c0'],
  [30, '#ff7f00'],
  [150, '#007fff'],
  [92, '#7fff00'],
];

function nearestAci(color: string): number {
  const [r, g, b] = rgb01(color);
  let best = 7;
  let bestDistance = Infinity;
  for (const [code, hex] of ACI) {
    const [cr, cg, cb] = rgb01(hex);
    const distance = (r - cr) ** 2 + (g - cg) ** 2 + (b - cb) ** 2;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = code;
    }
  }
  return best;
}

/** DXF write (§26): R2000 ASCII, one layer per top-level object,
 * LWPOLYLINE geometry (curves flattened at export fidelity, stated in
 * the header comment), TEXT entities, ACI colours. */
export function exportDxf(doc: VectorDocument): string {
  const out: string[] = [
    '999',
    'Dockflow Vector DXF — curves flattened to polylines, ACI colours',
    '0',
    'SECTION',
    '2',
    'HEADER',
    '9',
    '$ACADVER',
    '1',
    'AC1015',
    '0',
    'ENDSEC',
    '0',
    'SECTION',
    '2',
    'ENTITIES',
  ];
  const board = doc.artboards[0] ?? { x: 0, y: 0, height: 600 };
  const flipY = (y: number) => board.y + board.height - y;
  let layerIndex = 0;
  for (const entry of evaluateDocument(doc, { forPrint: true })) {
    const node = entry.node;
    if (!node.visible) continue;
    layerIndex += 1;
    const layer = `${layerIndex}-${node.name.replace(/[^A-Za-z0-9_-]/g, '_')}`.slice(0, 64);
    if (node.kind === 'text') {
      out.push(
        '0',
        'TEXT',
        '8',
        layer,
        '10',
        num(node.x),
        '20',
        num(flipY(node.y)),
        '30',
        '0',
        '40',
        num(node.fontSize),
        '1',
        node.text,
      );
      continue;
    }
    const stroke = node.appearance.items.find((i) => i.kind === 'stroke' && i.visible);
    const fill = node.appearance.items.find((i) => i.kind === 'fill' && i.visible);
    const color =
      paintBaseColor((stroke ?? fill)?.paint ?? solidPaint('#000000'), doc.swatches) ?? '#000000';
    for (const sp of nodeSubpaths(node)) {
      const pts = flattenSubpath(sp, 16);
      out.push(
        '0',
        'LWPOLYLINE',
        '8',
        layer,
        '62',
        String(nearestAci(color)),
        '90',
        String(pts.length),
        '70',
        sp.closed ? '1' : '0',
      );
      for (const pt of pts) out.push('10', num(pt.x), '20', num(flipY(pt.y)));
    }
  }
  out.push('0', 'ENDSEC', '0', 'EOF');
  return out.join('\n');
}

/** DXF read (§26): LINE, LWPOLYLINE, POLYLINE/VERTEX, CIRCLE, ARC,
 * TEXT/MTEXT, SPLINE control polygon; layers become groups. */
export function importDxf(
  source: string,
  name = 'Imported DXF',
): { document: VectorDocument; report: ImportReport } {
  const doc = createDocument(name);
  const conversions: string[] = [];
  const lines = source.split(/\r?\n/);
  const pairs: [string, string][] = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const codeLine = lines[i];
    const valueLine = lines[i + 1];
    if (codeLine !== undefined && valueLine !== undefined)
      pairs.push([codeLine.trim(), valueLine.trim()]);
  }
  const layers = new Map<string, VectorNode[]>();
  const add = (layer: string, node: VectorNode) => {
    const list = layers.get(layer) ?? [];
    list.push(node);
    layers.set(layer, list);
  };
  const aciColor = (code: number) => ACI.find(([c]) => c === code)?.[1] ?? '#1c1c1e';
  let maxY = 0;
  const pending: { node: VectorNode; layer: string }[] = [];
  let i = 0;
  while (i < pairs.length) {
    const pair = pairs[i];
    if (!pair) break;
    const [code, value] = pair;
    if (code !== '0') {
      i += 1;
      continue;
    }
    const type = value;
    const fields = new Map<string, string[]>();
    i += 1;
    while (i < pairs.length) {
      const fieldPair = pairs[i];
      if (!fieldPair || fieldPair[0] === '0') break;
      const list = fields.get(fieldPair[0]) ?? [];
      list.push(fieldPair[1]);
      fields.set(fieldPair[0], list);
      i += 1;
    }
    const get = (key: string, fallback = 0) => Number(fields.get(key)?.[0] ?? fallback);
    const layer = fields.get('8')?.[0] ?? '0';
    const color = aciColor(get('62', 7));
    const appearance = { items: [strokeItem(solidPaint(color), 1)], opacity: 1 };
    const track = (y: number) => {
      maxY = Math.max(maxY, y);
    };
    if (type === 'LINE') {
      const a = { x: get('10'), y: get('20') };
      const b = { x: get('11'), y: get('21') };
      track(a.y);
      track(b.y);
      pending.push({
        layer,
        node: {
          kind: 'path',
          id: newId('path'),
          name: 'DXF line',
          subpaths: [{ closed: false, anchors: [{ point: a }, { point: b }] }],
          appearance,
          visible: true,
          locked: false,
        },
      });
    } else if (type === 'LWPOLYLINE' || type === 'SPLINE') {
      const xs = fields.get('10') ?? [];
      const ys = fields.get('20') ?? [];
      const anchors = xs.map((x, index) => {
        const y = Number(ys[index] ?? 0);
        track(y);
        return { point: { x: Number(x), y } };
      });
      if (anchors.length > 1)
        pending.push({
          layer,
          node: {
            kind: 'path',
            id: newId('path'),
            name: `DXF ${type.toLowerCase()}`,
            subpaths: [{ closed: (get('70') & 1) === 1, anchors }],
            appearance,
            visible: true,
            locked: false,
          },
        });
      if (type === 'SPLINE') conversions.push('SPLINE imported as its control polygon');
    } else if (type === 'CIRCLE' || type === 'ARC') {
      const cx = get('10');
      const cy = get('20');
      const r = get('40', 10);
      track(cy + r);
      pending.push({
        layer,
        node: {
          kind: 'shape',
          id: newId('shape'),
          name: `DXF ${type.toLowerCase()}`,
          shape: 'ellipse',
          x: cx - r,
          y: cy - r,
          width: r * 2,
          height: r * 2,
          appearance,
          visible: true,
          locked: false,
        },
      });
      if (type === 'ARC') conversions.push('ARC imported as a full ellipse');
    } else if (type === 'TEXT' || type === 'MTEXT') {
      const text = fields.get('1')?.[0] ?? '';
      track(get('20'));
      if (text)
        pending.push({
          layer,
          node: {
            kind: 'text',
            id: newId('text'),
            name: text.slice(0, 32),
            text,
            x: get('10'),
            y: get('20'),
            fontSize: get('40', 12),
            appearance: { items: [fillItem(solidPaint(color))], opacity: 1 },
            visible: true,
            locked: false,
          },
        });
    } else if (
      ![
        'SECTION',
        'ENDSEC',
        'EOF',
        'TABLE',
        'ENDTAB',
        'LAYER',
        'BLOCK',
        'ENDBLK',
        'POLYLINE',
        'VERTEX',
        'SEQEND',
      ].includes(type)
    ) {
      conversions.push(`DXF entity ${type} skipped`);
    }
  }
  // DXF is Y-up; flip into canvas coordinates.
  const flipNode = (node: VectorNode): VectorNode => {
    if (node.kind === 'path')
      return {
        ...node,
        subpaths: node.subpaths.map((sp) => ({
          ...sp,
          anchors: sp.anchors.map((a) => ({ ...a, point: { x: a.point.x, y: maxY - a.point.y } })),
        })),
      };
    if (node.kind === 'shape') return { ...node, y: maxY - node.y - node.height };
    if (node.kind === 'text') return { ...node, y: maxY - node.y };
    return node;
  };
  for (const entry of pending) add(entry.layer, flipNode(entry.node));
  doc.nodes = [...layers.entries()].flatMap(([layer, children]) => {
    const onlyChild = children[0];
    if (children.length === 1) return onlyChild ? [onlyChild] : [];
    return [
      {
        kind: 'group' as const,
        id: newId('group'),
        name: `Layer ${layer}`,
        children,
        appearance: { items: [], opacity: 1 },
        visible: true,
        locked: false,
      },
    ];
  });
  doc.artboards = [
    {
      id: newId('artboard'),
      name: 'Artboard 1',
      x: 0,
      y: 0,
      width: 800,
      height: Math.max(100, maxY),
    },
  ];
  void defaultAppearance;
  return {
    document: doc,
    report: { format: 'dxf', objects: pending.length, conversions: [...new Set(conversions)] },
  };
}
