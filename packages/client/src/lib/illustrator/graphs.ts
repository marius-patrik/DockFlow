import {
  defaultAppearance,
  fillItem,
  type GraphSpec,
  type GraphType,
  newId,
  nodeBounds,
  solidPaint,
  strokeItem,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from './model';

/**
 * Graph objects (parity §20): data parsing, artwork generation for the
 * nine graph types, transpose and in-place regeneration. The generated
 * group is ordinary editable artwork; the spec keeps it live.
 */

function mapNodes(nodes: VectorNode[], fn: (node: VectorNode) => VectorNode): VectorNode[] {
  return nodes.map((node) => {
    const next = fn(node);
    return next.kind === 'group' ? { ...next, children: mapNodes(next.children, fn) } : next;
  });
}

function findNode(doc: VectorDocument, id: string): VectorNode | null {
  let found: VectorNode | null = null;
  mapNodes(doc.nodes, (node) => {
    if (node.id === id) found = node;
    return node;
  });
  return found;
}

export const GRAPH_COLORS: [string, ...string[]] = [
  '#1971c2',
  '#e8590c',
  '#2f9e44',
  '#7048e8',
  '#e64980',
  '#f08c00',
  '#1098ad',
  '#868e96',
  '#a61e4d',
  '#5f3dc4',
];

/** Parse pasted/imported graph data (TSV/CSV/semicolon, header row). */
export function parseGraphData(text: string): {
  data: number[][];
  categories: string[];
  seriesNames: string[];
} {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return { data: [], categories: [], seriesNames: [] };
  const firstLine = lines[0] ?? '';
  const delimiter = firstLine.includes('\t') ? '\t' : firstLine.includes(';') ? ';' : ',';
  const rows = lines.map((l) => l.split(delimiter).map((c) => c.trim()));
  const numeric = (v: string) => v !== '' && !Number.isNaN(Number(v.replace(',', '.')));
  const headerCells = (rows[0] ?? []).slice(1);
  const hasHeader = headerCells.some((c) => !numeric(c));
  const seriesNames = hasHeader ? headerCells : headerCells.map((_, i) => `Series ${i + 1}`);
  const body = hasHeader ? rows.slice(1) : rows;
  const categories = body.map((r, i) => r[0] || `Category ${i + 1}`);
  const data = body.map((r) =>
    seriesNames.map((_, i) => {
      const value = Number((r[i + 1] ?? '0').replace(',', '.'));
      return Number.isFinite(value) ? value : 0;
    }),
  );
  return { data, categories, seriesNames };
}

export function transposeGraphData(spec: GraphSpec): GraphSpec {
  const series = spec.seriesNames.length;
  const data = Array.from({ length: series }, (_, s) => spec.data.map((row) => row[s] ?? 0));
  return { ...spec, data, categories: spec.seriesNames, seriesNames: spec.categories };
}

const rectNode = (
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
): VectorNode => ({
  kind: 'shape',
  id: newId('graph'),
  name,
  shape: 'rect',
  x,
  y,
  width: Math.max(0.1, w),
  height: Math.max(0.1, h),
  appearance: { items: [fillItem(solidPaint(color))], opacity: 1 },
  visible: true,
  locked: false,
});
const polyNode = (
  name: string,
  pts: Vec[],
  color: string,
  closed: boolean,
  strokeOnly = false,
): VectorNode => ({
  kind: 'path',
  id: newId('graph'),
  name,
  subpaths: [{ closed, anchors: pts.map((point) => ({ point })) }],
  appearance: {
    items: strokeOnly ? [strokeItem(solidPaint(color), 2)] : [fillItem(solidPaint(color))],
    opacity: 1,
  },
  visible: true,
  locked: false,
});
const labelNode = (text: string, x: number, y: number, size = 10): VectorNode => ({
  kind: 'text',
  id: newId('graph-label'),
  name: text,
  text,
  x,
  y,
  fontSize: size,
  appearance: { items: [fillItem(solidPaint('#343a40'))], opacity: 1 },
  visible: true,
  locked: false,
});

/** Generate the artwork group for a graph spec inside `rect`. */
export function graphArtwork(
  spec: GraphSpec,
  rect: { x: number; y: number; width: number; height: number },
): VectorNode {
  const children: VectorNode[] = [];
  const legendWidth = spec.legend === 'right' ? 110 : 0;
  const plot = {
    x: rect.x + 44,
    y: rect.y + 16,
    width: Math.max(40, rect.width - 60 - legendWidth),
    height: Math.max(40, rect.height - 64),
  };
  const flat = spec.data.flat();
  const max = Math.max(1, ...flat.map((v) => Math.abs(v)));
  const stackedMax = Math.max(
    1,
    ...spec.data.map((row) => row.reduce((a, b) => a + Math.max(0, b), 0)),
  );
  const scaleMax = spec.type.startsWith('stacked') ? stackedMax : max;
  const baseY = plot.y + plot.height;
  const yFor = (value: number) => baseY - (value / scaleMax) * plot.height;
  const categories = Math.max(1, spec.data.length);
  const series = Math.max(1, spec.seriesNames.length);
  const color = (i: number) => GRAPH_COLORS[i % GRAPH_COLORS.length] ?? GRAPH_COLORS[0];

  if (spec.type !== 'pie' && spec.type !== 'radar') {
    // Axes + gridlines + value labels.
    for (let i = 0; i <= 4; i++) {
      const value = (scaleMax * i) / 4;
      const y = yFor(value);
      children.push(
        polyNode(
          'Gridline',
          [
            { x: plot.x, y },
            { x: plot.x + plot.width, y },
          ],
          '#dee2e6',
          false,
          true,
        ),
      );
      children.push(labelNode(String(Math.round(value * 100) / 100), plot.x - 34, y + 3, 9));
    }
    children.push(
      polyNode(
        'Axis',
        [
          { x: plot.x, y: plot.y },
          { x: plot.x, y: baseY },
          { x: plot.x + plot.width, y: baseY },
        ],
        '#868e96',
        false,
        true,
      ),
    );
  }

  if (spec.type === 'column' || spec.type === 'stacked-column') {
    const slot = plot.width / categories;
    spec.data.forEach((row, c) => {
      let stackY = baseY;
      row.forEach((value, s) => {
        const h = (Math.abs(value) / scaleMax) * plot.height;
        if (spec.type === 'stacked-column') {
          stackY -= h;
          children.push(
            rectNode(
              `${spec.categories[c]} ${spec.seriesNames[s]}`,
              plot.x + c * slot + slot * 0.18,
              stackY,
              slot * 0.64,
              h,
              color(s),
            ),
          );
        } else {
          const w = (slot * 0.72) / series;
          children.push(
            rectNode(
              `${spec.categories[c]} ${spec.seriesNames[s]}`,
              plot.x + c * slot + slot * 0.14 + s * w,
              baseY - h,
              w * 0.9,
              h,
              color(s),
            ),
          );
        }
        if (spec.design === 'repeating' && h > 18) {
          for (let y = baseY - 14; y > baseY - h + 4; y -= 14)
            children.push(
              polyNode(
                'Design repeat',
                [
                  { x: plot.x + c * slot + slot * 0.18, y },
                  { x: plot.x + c * slot + slot * 0.82, y },
                ],
                '#ffffff',
                false,
                true,
              ),
            );
        }
      });
      children.push(labelNode(spec.categories[c] ?? '', plot.x + c * slot + 2, baseY + 14, 9));
    });
  } else if (spec.type === 'bar' || spec.type === 'stacked-bar') {
    const slot = plot.height / categories;
    spec.data.forEach((row, c) => {
      let stackX = plot.x;
      row.forEach((value, s) => {
        const w = (Math.abs(value) / scaleMax) * plot.width;
        if (spec.type === 'stacked-bar') {
          children.push(
            rectNode(
              `${spec.categories[c]} ${spec.seriesNames[s]}`,
              stackX,
              plot.y + c * slot + slot * 0.18,
              w,
              slot * 0.64,
              color(s),
            ),
          );
          stackX += w;
        } else {
          const h = (slot * 0.72) / series;
          children.push(
            rectNode(
              `${spec.categories[c]} ${spec.seriesNames[s]}`,
              plot.x,
              plot.y + c * slot + slot * 0.14 + s * h,
              w,
              h * 0.9,
              color(s),
            ),
          );
        }
      });
      children.push(
        labelNode(spec.categories[c] ?? '', plot.x - 40, plot.y + c * slot + slot / 2, 9),
      );
    });
  } else if (spec.type === 'line' || spec.type === 'area' || spec.type === 'scatter') {
    for (let s = 0; s < series; s++) {
      const pts = spec.data.map((row, c) => ({
        x: plot.x + (categories === 1 ? plot.width / 2 : (c / (categories - 1)) * plot.width),
        y: yFor(row[s] ?? 0),
      }));
      if (spec.type === 'area')
        children.push(
          polyNode(
            spec.seriesNames[s] ?? `Series ${s + 1}`,
            [...pts, { x: plot.x + plot.width, y: baseY }, { x: plot.x, y: baseY }],
            color(s),
            true,
          ),
        );
      if (spec.type !== 'scatter')
        children.push(
          polyNode(spec.seriesNames[s] ?? `Series ${s + 1}`, pts, color(s), false, true),
        );
      for (const pt of pts)
        children.push({
          kind: 'shape',
          id: newId('graph-marker'),
          name: 'Marker',
          shape: 'ellipse',
          x: pt.x - 3,
          y: pt.y - 3,
          width: 6,
          height: 6,
          appearance: { items: [fillItem(solidPaint(color(s)))], opacity: 1 },
          visible: true,
          locked: false,
        });
    }
    spec.categories.forEach((cat, c) => {
      children.push(
        labelNode(
          cat,
          plot.x + (categories === 1 ? 0 : (c / (categories - 1)) * plot.width) - 8,
          baseY + 14,
          9,
        ),
      );
    });
  } else if (spec.type === 'pie') {
    const values = spec.data.map((row) => Math.max(0, row[0] ?? 0));
    const total = values.reduce((a, b) => a + b, 0) || 1;
    const cx = plot.x + plot.width / 2;
    const cy = plot.y + plot.height / 2;
    const r = Math.min(plot.width, plot.height) / 2;
    let angle = -Math.PI / 2;
    values.forEach((value, i) => {
      const sweep = (value / total) * Math.PI * 2;
      const pts: Vec[] = [{ x: cx, y: cy }];
      const steps = Math.max(2, Math.round(sweep / 0.08));
      for (let k = 0; k <= steps; k++) {
        const a = angle + (sweep * k) / steps;
        pts.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
      }
      children.push(polyNode(spec.categories[i] ?? `Slice ${i + 1}`, pts, color(i), true));
      const mid = angle + sweep / 2;
      children.push(
        labelNode(
          `${Math.round((value / total) * 100)}%`,
          cx + r * 0.65 * Math.cos(mid) - 10,
          cy + r * 0.65 * Math.sin(mid),
          10,
        ),
      );
      angle += sweep;
    });
  } else {
    // Radar: one polygon per series over category spokes.
    const cx = plot.x + plot.width / 2;
    const cy = plot.y + plot.height / 2;
    const r = Math.min(plot.width, plot.height) / 2;
    for (let ring = 1; ring <= 4; ring++) {
      const pts = spec.categories.map((_, c) => {
        const a = -Math.PI / 2 + (c / categories) * Math.PI * 2;
        return { x: cx + ((r * ring) / 4) * Math.cos(a), y: cy + ((r * ring) / 4) * Math.sin(a) };
      });
      children.push(polyNode('Radar grid', pts, '#dee2e6', true, true));
    }
    spec.categories.forEach((cat, c) => {
      const a = -Math.PI / 2 + (c / categories) * Math.PI * 2;
      children.push(labelNode(cat, cx + (r + 8) * Math.cos(a) - 10, cy + (r + 8) * Math.sin(a), 9));
    });
    for (let s = 0; s < series; s++) {
      const pts = spec.data.map((row, c) => {
        const a = -Math.PI / 2 + (c / categories) * Math.PI * 2;
        const rr = r * Math.min(1, Math.abs(row[s] ?? 0) / scaleMax);
        return { x: cx + rr * Math.cos(a), y: cy + rr * Math.sin(a) };
      });
      children.push(polyNode(spec.seriesNames[s] ?? `Series ${s + 1}`, pts, color(s), true, true));
    }
  }

  if (spec.legend !== 'none') {
    const names = spec.type === 'pie' ? spec.categories : spec.seriesNames;
    names.forEach((name, i) => {
      const lx =
        spec.legend === 'right' ? rect.x + rect.width - legendWidth + 8 : rect.x + 44 + i * 110;
      const ly = spec.legend === 'right' ? rect.y + 20 + i * 18 : rect.y + rect.height - 12;
      children.push(rectNode('Legend swatch', lx, ly - 9, 10, 10, color(i)));
      children.push(labelNode(name, lx + 14, ly, 10));
    });
  }
  if (spec.valueAxisTitle)
    children.push(labelNode(spec.valueAxisTitle, rect.x + 4, rect.y + 12, 10));
  if (spec.categoryAxisTitle)
    children.push(
      labelNode(spec.categoryAxisTitle, plot.x + plot.width / 2 - 30, rect.y + rect.height - 2, 10),
    );
  const appearance = defaultAppearance();
  appearance.items = [];
  return {
    kind: 'group',
    id: spec.nodeId,
    name: `Graph (${spec.type})`,
    children,
    appearance,
    visible: true,
    locked: false,
  };
}

/** Replace a graph's artwork group in place (data edited / dataset applied). */
export function regenerateGraph(doc: VectorDocument, spec: GraphSpec): VectorDocument {
  const existing = findNode(doc, spec.nodeId);
  const bounds = existing ? nodeBounds(existing) : { x: 60, y: 60, width: 420, height: 300 };
  const artwork = graphArtwork(spec, bounds);
  const nodes = existing
    ? mapNodes(doc.nodes, (node) => (node.id === spec.nodeId ? artwork : node))
    : [...doc.nodes, artwork];
  return {
    ...doc,
    nodes,
    graphs: doc.graphs.some((g) => g.id === spec.id)
      ? doc.graphs.map((g) => (g.id === spec.id ? spec : g))
      : [...doc.graphs, spec],
  };
}

export function createGraph(
  doc: VectorDocument,
  type: GraphType,
  data: number[][],
  categories: string[],
  seriesNames: string[],
): { document: VectorDocument; graph: GraphSpec } {
  const spec: GraphSpec = {
    id: newId('graph'),
    nodeId: newId('graph-node'),
    type,
    data,
    categories,
    seriesNames,
    legend: 'right',
    valueAxisTitle: '',
    categoryAxisTitle: '',
    design: 'flat',
  };
  return { document: regenerateGraph(doc, spec), graph: spec };
}
