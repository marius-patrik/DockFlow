import {
  type Anchor,
  type Appearance,
  createDocument,
  defaultAppearance,
  newId,
  nodeSubpaths,
  round,
  type Subpath,
  subpathToPathData,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from './model';

/** SVG import/export for the Illustrator scene model (slice 1 subset:
 * path/rect/circle/ellipse/line/polygon/polyline/text/groups, transforms,
 * fill/stroke/opacity). Runs server-side via the illustrator router. */

const num = (v: string | undefined, fallback = 0) => {
  const n = Number.parseFloat(v ?? '');
  return Number.isFinite(n) ? n : fallback;
};
function attrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/([\w:-]+)\s*=\s*"([^"]*)"|([\w:-]+)\s*=\s*'([^']*)'/g)) {
    out[m[1] ?? m[3]] = m[2] ?? m[4];
  }
  return out;
}
type Matrix = [number, number, number, number, number, number];
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];
function multiply(a: Matrix, b: Matrix): Matrix {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ];
}
function parseTransform(value: string | undefined): Matrix {
  if (!value) return IDENTITY;
  let result = IDENTITY;
  for (const m of value.matchAll(/(\w+)\(([^)]*)\)/g)) {
    const args = m[2]
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number);
    let t: Matrix = IDENTITY;
    if (m[1] === 'translate') t = [1, 0, 0, 1, args[0] ?? 0, args[1] ?? 0];
    else if (m[1] === 'scale') t = [args[0] ?? 1, 0, 0, args[1] ?? args[0] ?? 1, 0, 0];
    else if (m[1] === 'rotate') {
      const r = ((args[0] ?? 0) * Math.PI) / 180;
      const rot: Matrix = [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0];
      t =
        args.length >= 3
          ? multiply(multiply([1, 0, 0, 1, args[1], args[2]], rot), [
              1,
              0,
              0,
              1,
              -args[1],
              -args[2],
            ])
          : rot;
    } else if (m[1] === 'matrix' && args.length === 6) t = args as Matrix;
    result = multiply(result, t);
  }
  return result;
}
const apply = (m: Matrix, v: Vec): Vec => ({
  x: m[0] * v.x + m[2] * v.y + m[4],
  y: m[1] * v.x + m[3] * v.y + m[5],
});
function appearanceOf(a: Record<string, string>, parent: Appearance): Appearance {
  const style: Record<string, string> = {};
  for (const part of (a.style ?? '').split(';')) {
    const [k, v] = part.split(':');
    if (k && v) style[k.trim()] = v.trim();
  }
  const pick = (k: string) => a[k] ?? style[k];
  const fill = pick('fill');
  const stroke = pick('stroke');
  return {
    fill: fill === 'none' ? null : (fill ?? parent.fill),
    stroke: stroke === 'none' ? null : (stroke ?? parent.stroke),
    strokeWidth: num(pick('stroke-width'), parent.strokeWidth),
    opacity: num(pick('opacity'), parent.opacity),
  };
}
/** Parse SVG path data (M/L/H/V/C/S/Q/T/Z, absolute + relative, arcs -> lines). */
export function parsePathData(d: string): Subpath[] {
  const tokens = d.match(/[MLHVCSTQZmlhvcstqzAa]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) ?? [];
  const subpaths: Subpath[] = [];
  let current: Subpath | null = null;
  let pos: Vec = { x: 0, y: 0 };
  let start: Vec = { x: 0, y: 0 };
  let prevControl: Vec | null = null;
  let cmd = '';
  let i = 0;
  const read = () => Number.parseFloat(tokens[i++] ?? '0');
  const point = (relative: boolean): Vec => {
    const p = { x: read(), y: read() };
    return relative ? { x: pos.x + p.x, y: pos.y + p.y } : p;
  };
  const ensure = () => {
    if (!current) {
      current = { anchors: [{ point: { ...pos } }], closed: false };
      subpaths.push(current);
    }
    return current;
  };
  while (i < tokens.length) {
    if (/[A-Za-z]/.test(tokens[i])) cmd = tokens[i++];
    const relative = cmd === cmd.toLowerCase() && cmd !== 'Z' && cmd !== 'z';
    switch (cmd.toUpperCase()) {
      case 'M': {
        pos = point(relative);
        start = { ...pos };
        current = { anchors: [{ point: { ...pos } }], closed: false };
        subpaths.push(current);
        cmd = relative ? 'l' : 'L';
        break;
      }
      case 'L':
        pos = point(relative);
        ensure().anchors.push({ point: { ...pos } });
        break;
      case 'H': {
        const v = read();
        pos = { x: relative ? pos.x + v : v, y: pos.y };
        ensure().anchors.push({ point: { ...pos } });
        break;
      }
      case 'V': {
        const v = read();
        pos = { x: pos.x, y: relative ? pos.y + v : v };
        ensure().anchors.push({ point: { ...pos } });
        break;
      }
      case 'C': {
        const c1 = point(relative);
        const c2 = point(relative);
        const end = point(relative);
        const sp = ensure();
        sp.anchors[sp.anchors.length - 1].outHandle = c1;
        sp.anchors.push({ point: end, inHandle: c2 });
        prevControl = c2;
        pos = end;
        break;
      }
      case 'S': {
        const c2 = point(relative);
        const end = point(relative);
        const sp = ensure();
        if (prevControl) {
          sp.anchors[sp.anchors.length - 1].outHandle = {
            x: 2 * pos.x - prevControl.x,
            y: 2 * pos.y - prevControl.y,
          };
        }
        sp.anchors.push({ point: end, inHandle: c2 });
        prevControl = c2;
        pos = end;
        break;
      }
      case 'Q':
      case 'T': {
        const q =
          cmd.toUpperCase() === 'Q'
            ? point(relative)
            : prevControl
              ? { x: 2 * pos.x - prevControl.x, y: 2 * pos.y - prevControl.y }
              : { ...pos };
        const end = point(relative);
        const sp = ensure();
        sp.anchors[sp.anchors.length - 1].outHandle = {
          x: pos.x + (2 / 3) * (q.x - pos.x),
          y: pos.y + (2 / 3) * (q.y - pos.y),
        };
        sp.anchors.push({
          point: end,
          inHandle: { x: end.x + (2 / 3) * (q.x - end.x), y: end.y + (2 / 3) * (q.y - end.y) },
        });
        prevControl = q;
        pos = end;
        break;
      }
      case 'A': {
        read();
        read();
        read();
        read();
        read();
        pos = point(relative);
        ensure().anchors.push({ point: { ...pos } });
        break;
      }
      case 'Z':
        if (current) current.closed = true;
        pos = { ...start };
        current = null;
        break;
      default:
        i++;
    }
    if (!'CSQTcsqt'.includes(cmd)) prevControl = null;
  }
  return subpaths.filter((sp) => sp.anchors.length > 0);
}
function transformSubpaths(subpaths: Subpath[], m: Matrix): Subpath[] {
  if (m === IDENTITY) return subpaths;
  const mapAnchor = (a: Anchor): Anchor => ({
    point: apply(m, a.point),
    inHandle: a.inHandle ? apply(m, a.inHandle) : undefined,
    outHandle: a.outHandle ? apply(m, a.outHandle) : undefined,
    smooth: a.smooth,
  });
  return subpaths.map((sp) => ({ closed: sp.closed, anchors: sp.anchors.map(mapAnchor) }));
}
export function importSvg(svg: string, name = 'Imported artwork'): VectorDocument {
  const doc = createDocument(name);
  const root = attrs(svg.match(/<svg[^>]*>/)?.[0] ?? '');
  const viewBox = (root.viewBox ?? '')
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(Number);
  if (viewBox.length === 4) {
    doc.artboards[0] = {
      ...doc.artboards[0],
      x: viewBox[0],
      y: viewBox[1],
      width: viewBox[2],
      height: viewBox[3],
    };
  } else if (root.width && root.height) {
    doc.artboards[0].width = num(root.width, 800);
    doc.artboards[0].height = num(root.height, 600);
  }
  const nodes: VectorNode[] = [];
  const stack: { matrix: Matrix; appearance: Appearance }[] = [
    { matrix: IDENTITY, appearance: { ...defaultAppearance(), fill: '#000000', stroke: null } },
  ];
  const tagRe =
    /<(\/?)(g|path|rect|circle|ellipse|line|polygon|polyline|text)\b([^>]*?)(\/?)>(?:([^<]*)<\/text>)?/g;
  for (const m of svg.matchAll(tagRe)) {
    const [, closing, tag, attrText, selfClose, textContent] = m;
    if (closing) {
      if (tag === 'g' && stack.length > 1) stack.pop();
      continue;
    }
    const a = attrs(attrText);
    const parent = stack[stack.length - 1];
    const matrix = multiply(parent.matrix, parseTransform(a.transform));
    const appearance = appearanceOf(a, parent.appearance);
    if (tag === 'g') {
      if (!selfClose) stack.push({ matrix, appearance });
      continue;
    }
    const base = { id: newId(), name: a.id ?? tag, appearance, visible: true, locked: false };
    if (tag === 'path') {
      nodes.push({
        ...base,
        kind: 'path',
        subpaths: transformSubpaths(parsePathData(a.d ?? ''), matrix),
      });
    } else if (tag === 'rect' || tag === 'circle' || tag === 'ellipse') {
      const isRect = tag === 'rect';
      const cx = num(a.cx);
      const cy = num(a.cy);
      const rx = tag === 'circle' ? num(a.r) : num(a.rx);
      const ry = tag === 'circle' ? num(a.r) : num(a.ry);
      const x = isRect ? num(a.x) : cx - rx;
      const y = isRect ? num(a.y) : cy - ry;
      const w = isRect ? num(a.width) : rx * 2;
      const h = isRect ? num(a.height) : ry * 2;
      const shapeNode: VectorNode = {
        ...base,
        kind: 'shape',
        shape: isRect ? 'rect' : 'ellipse',
        x,
        y,
        width: w,
        height: h,
      };
      nodes.push(
        matrix === IDENTITY
          ? shapeNode
          : { ...base, kind: 'path', subpaths: transformSubpaths(nodeSubpaths(shapeNode), matrix) },
      );
    } else if (tag === 'line' || tag === 'polygon' || tag === 'polyline') {
      const pts: Vec[] =
        tag === 'line'
          ? [
              { x: num(a.x1), y: num(a.y1) },
              { x: num(a.x2), y: num(a.y2) },
            ]
          : (a.points ?? '')
              .trim()
              .split(/[\s,]+/)
              .filter(Boolean)
              .map(Number)
              .reduce<Vec[]>((acc, v, idx, arr) => {
                if (idx % 2 === 0) acc.push({ x: v, y: arr[idx + 1] ?? 0 });
                return acc;
              }, []);
      nodes.push({
        ...base,
        kind: 'path',
        subpaths: transformSubpaths(
          [{ closed: tag === 'polygon', anchors: pts.map((point) => ({ point })) }],
          matrix,
        ),
      });
    } else if (tag === 'text') {
      const origin = apply(matrix, { x: num(a.x), y: num(a.y) });
      nodes.push({
        ...base,
        kind: 'text',
        text: (textContent ?? '').trim(),
        x: origin.x,
        y: origin.y,
        fontSize: num(a['font-size'], 24),
      });
    }
  }
  doc.nodes = nodes;
  return doc;
}
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
export function exportSvg(doc: VectorDocument): string {
  const board = doc.artboards[0] ?? { x: 0, y: 0, width: 800, height: 600, name: 'Artboard' };
  const parts = doc.nodes
    .filter((n) => n.visible)
    .map((node) => {
      const a = node.appearance;
      const paint = `fill="${a.fill ?? 'none'}" stroke="${a.stroke ?? 'none'}" stroke-width="${round(a.strokeWidth)}" opacity="${round(a.opacity)}"`;
      if (node.kind === 'text' && !node.glyphSubpaths) {
        return `  <text x="${round(node.x)}" y="${round(node.y)}" font-size="${round(node.fontSize)}" ${paint}>${esc(node.text)}</text>`;
      }
      const d = nodeSubpaths(node).map(subpathToPathData).join(' ');
      return `  <path id="${esc(node.name)}" d="${d}" ${paint}/>`;
    });
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${board.x} ${board.y} ${board.width} ${board.height}" width="${board.width}" height="${board.height}">`,
    ...parts,
    '</svg>',
    '',
  ].join('\n');
}
