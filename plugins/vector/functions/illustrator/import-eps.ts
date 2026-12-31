import type { ImportReport } from './formats';
import {
  createDocument,
  fillItem,
  newId,
  type Subpath,
  solidPaint,
  strokeItem,
  type VectorDocument,
  type VectorNode,
} from './model';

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
