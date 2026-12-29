import {
  newId,
  nodeBounds,
  normalizePaint,
  type Paint,
  type PatternPaint,
  type PatternTileType,
  type Swatch,
  type VectorDocument,
  type VectorNode,
} from './model';

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Pattern system (parity §8 Patterns): tile types, placements,
 * pattern maker from selection, libraries, transform-pattern-only,
 * expand to objects, swatch update propagation. Pure engine. */

export const PATTERN_TILE_TYPES: PatternTileType[] = [
  'grid',
  'brick-row',
  'brick-column',
  'hex-column',
  'hex-row',
];

export function defaultPatternPaint(patch: Partial<PatternPaint> = {}): PatternPaint {
  return normalizePaint({
    type: 'pattern',
    motif: 'dots',
    foreground: '#1c1c1e',
    background: '#ffffff',
    scale: 24,
    rotation: 0,
    offsetX: 0,
    offsetY: 0,
    tileType: 'grid',
    editing: { dimCopies: true, showTileEdge: true, copies: 5, fade: 0.5 },
    ...patch,
  }) as PatternPaint;
}

export function patternTileSize(paint: PatternPaint): { width: number; height: number } {
  const sx = paint.scaleX ?? 1;
  const sy = paint.scaleY ?? 1;
  return {
    width: Math.max(2, (paint.tileWidth ?? paint.scale) * sx),
    height: Math.max(2, (paint.tileHeight ?? paint.scale) * sy),
  };
}

/** Row/column pitch + alternate offset for a tile type. */
export function patternPitch(paint: PatternPaint): {
  pitchX: number;
  pitchY: number;
  altOffsetX: number;
  altOffsetY: number;
} {
  const { width, height } = patternTileSize(paint);
  switch (paint.tileType ?? 'grid') {
    case 'brick-row':
      return { pitchX: width, pitchY: height, altOffsetX: width / 2, altOffsetY: 0 };
    case 'brick-column':
      return { pitchX: width, pitchY: height, altOffsetX: 0, altOffsetY: height / 2 };
    case 'hex-column':
      return { pitchX: width * 0.75, pitchY: height, altOffsetX: 0, altOffsetY: height / 2 };
    case 'hex-row':
      return { pitchX: width, pitchY: height * 0.75, altOffsetX: width / 2, altOffsetY: 0 };
    default:
      return { pitchX: width, pitchY: height, altOffsetX: 0, altOffsetY: 0 };
  }
}

export interface PatternPlacement {
  x: number;
  y: number;
  col: number;
  row: number;
}

/** Tile placements covering bounds (capped), honouring tile type,
 * rotation is applied by the renderer around offset; placements are
 * in unrotated tile space. Overlap order: front = later placements
 * last (paint order), back = reversed. */
export function patternPlacements(
  paint: PatternPaint,
  bounds: Bounds,
  cap = 4096,
): PatternPlacement[] {
  const { pitchX, pitchY, altOffsetX, altOffsetY } = patternPitch(paint);
  const col0 = Math.floor((bounds.x - paint.offsetX) / pitchX) - 1;
  const col1 = Math.ceil((bounds.x + bounds.width - paint.offsetX) / pitchX) + 1;
  const row0 = Math.floor((bounds.y - paint.offsetY) / pitchY) - 1;
  const row1 = Math.ceil((bounds.y + bounds.height - paint.offsetY) / pitchY) + 1;
  const out: PatternPlacement[] = [];
  for (let row = row0; row <= row1 && out.length < cap; row++) {
    for (let col = col0; col <= col1 && out.length < cap; col++) {
      const altRow = Math.abs(row % 2) === 1;
      const altCol = Math.abs(col % 2) === 1;
      out.push({
        x: paint.offsetX + col * pitchX + (altRow ? altOffsetX : 0),
        y: paint.offsetY + row * pitchY + (altCol ? altOffsetY : 0),
        col,
        row,
      });
    }
  }
  return paint.overlapFront === false ? out.reverse() : out;
}

/** Tile-local coordinates of a document point (for sampling). */
export function patternLocalPoint(
  paint: PatternPaint,
  point: { x: number; y: number },
): { u: number; v: number } {
  const { width, height } = patternTileSize(paint);
  const { pitchX, pitchY, altOffsetX, altOffsetY } = patternPitch(paint);
  const rad = (-paint.rotation * Math.PI) / 180;
  const px = point.x - paint.offsetX;
  const py = point.y - paint.offsetY;
  const rx = px * Math.cos(rad) - py * Math.sin(rad);
  const ry = px * Math.sin(rad) + py * Math.cos(rad);
  const row = Math.floor(ry / pitchY);
  const col = Math.floor(rx / pitchX);
  const shiftX = Math.abs(row % 2) === 1 ? altOffsetX : 0;
  const shiftY = Math.abs(col % 2) === 1 ? altOffsetY : 0;
  const u = (((rx - shiftX) % width) + width) % width;
  const v = (((ry - shiftY) % height) + height) % height;
  return { u: u / width, v: v / height };
}

export function samplePatternMotif(paint: PatternPaint, u: number, v: number): boolean {
  switch (paint.motif) {
    case 'stripes':
      return u < 0.5;
    case 'checker':
      return (Math.floor(u * 2) + Math.floor(v * 2)) % 2 === 0;
    case 'dots':
      return Math.hypot(u - 0.5, v - 0.5) < 0.28;
    case 'grid':
      return u < 0.12 || v < 0.12;
    case 'crosshatch':
      return u < 0.14 || v < 0.14 || Math.abs(u - v) < 0.1;
  }
}

/** Transform pattern only (tilde-drag / Transform dialog toggles):
 * moves/rotates/scales the tile, artwork untouched. */
export function transformPatternOnly(
  paint: PatternPaint,
  t: { dx?: number; dy?: number; rotation?: number; scaleX?: number; scaleY?: number },
): PatternPaint {
  return normalizePaint({
    ...paint,
    offsetX: paint.offsetX + (t.dx ?? 0),
    offsetY: paint.offsetY + (t.dy ?? 0),
    rotation: paint.rotation + (t.rotation ?? 0),
    scaleX: (paint.scaleX ?? 1) * (t.scaleX ?? 1),
    scaleY: (paint.scaleY ?? 1) * (t.scaleY ?? 1),
  }) as PatternPaint;
}

function translateNode(node: VectorNode, dx: number, dy: number): VectorNode {
  const copy = structuredClone(node) as unknown as Record<string, unknown>;
  const shift = (o: unknown): void => {
    if (!o || typeof o !== 'object') return;
    const r = o as Record<string, unknown>;
    if (typeof r.x === 'number' && typeof r.y === 'number' && !('children' in r)) {
      r.x += dx;
      r.y += dy;
    }
    for (const v of Object.values(r)) {
      if (Array.isArray(v)) v.forEach(shift);
      else if (v && typeof v === 'object') shift(v);
    }
  };
  // Only geometry-bearing fields: anchors/handles/points/centre.
  if (typeof copy.x === 'number') copy.x += dx;
  if (typeof copy.y === 'number') copy.y += dy;
  for (const key of ['subpaths', 'anchors', 'points', 'center', 'start', 'end']) {
    if (key in copy) shift(copy[key]);
  }
  if (copy.kind === 'group' && Array.isArray(copy.children)) {
    copy.children = (copy.children as VectorNode[]).map((c) => translateNode(c, dx, dy));
  }
  copy.id = newId('node');
  return copy as unknown as VectorNode;
}

/** Pattern maker: snapshot selection as tile artwork + pattern swatch.
 * A tile-bounds object (no fill/stroke rect named "Pattern Tile") in
 * the selection defines the tile; otherwise selection bounds do. */
export function patternFromSelection(
  doc: VectorDocument,
  nodeIds: string[],
  name = 'New Pattern',
): { document: VectorDocument; swatch: Swatch; paint: PatternPaint } {
  const selected = doc.nodes.filter((n) => nodeIds.includes(n.id));
  if (selected.length === 0) throw new Error('Select artwork to make a pattern from');
  const tileBoundsNode = selected.find((n) => n.name === 'Pattern Tile');
  const artworkNodes = selected.filter((n) => n !== tileBoundsNode);
  const bounds = tileBoundsNode
    ? nodeBounds(tileBoundsNode)
    : (artworkNodes.reduce<Bounds | null>((acc, n) => {
        const b = nodeBounds(n);
        if (!acc) return b;
        const x = Math.min(acc.x, b.x);
        const y = Math.min(acc.y, b.y);
        return {
          x,
          y,
          width: Math.max(acc.x + acc.width, b.x + b.width) - x,
          height: Math.max(acc.y + acc.height, b.y + b.height) - y,
        };
      }, null) ?? { x: 0, y: 0, width: 48, height: 48 });
  const artwork = artworkNodes.map((n) => translateNode(n, -bounds.x, -bounds.y));
  const swatch: Swatch = {
    id: newId('swatch'),
    name,
    color: '#808080',
    kind: 'pattern',
    global: true,
    paint: undefined,
  } as Swatch;
  const paint = defaultPatternPaint({
    tileWidth: Math.max(2, Math.round(bounds.width * 100) / 100),
    tileHeight: Math.max(2, Math.round(bounds.height * 100) / 100),
    scale: Math.max(2, Math.round(bounds.width * 100) / 100),
    artwork,
    swatchId: swatch.id,
    background: null,
  });
  (swatch as { paint?: Paint }).paint = paint;
  return { document: { ...doc, swatches: [...doc.swatches, swatch] }, swatch, paint };
}

/** Editing a pattern swatch propagates to every referencing paint. */
export function updatePatternSwatch(
  doc: VectorDocument,
  swatchId: string,
  paint: PatternPaint,
): VectorDocument {
  const next = { ...paint, swatchId };
  const mapPaint = (p: Paint): Paint =>
    p.type === 'pattern' && p.swatchId === swatchId
      ? { ...next, offsetX: p.offsetX, offsetY: p.offsetY, rotation: p.rotation }
      : p;
  const mapNode = (node: VectorNode): VectorNode => {
    const mapped = {
      ...node,
      appearance: {
        ...node.appearance,
        items: node.appearance.items.map((i) => ({ ...i, paint: mapPaint(i.paint) })),
      },
    };
    if (mapped.kind === 'group') mapped.children = mapped.children.map(mapNode);
    return mapped;
  };
  return {
    ...doc,
    nodes: doc.nodes.map(mapNode),
    swatches: doc.swatches.map((s) => (s.id === swatchId ? { ...s, paint: next } : s)),
  };
}

export function applyPatternToSelection(
  doc: VectorDocument,
  nodeIds: string[],
  paint: PatternPaint,
  target: 'fill' | 'stroke' = 'fill',
): VectorDocument {
  const mapNode = (node: VectorNode): VectorNode => {
    if (!nodeIds.includes(node.id)) {
      return node.kind === 'group' ? { ...node, children: node.children.map(mapNode) } : node;
    }
    const items = [...node.appearance.items];
    const index = items.findIndex((i) => i.kind === target);
    const existingItem = items[index];
    if (index >= 0 && existingItem)
      items[index] = { ...existingItem, paint: structuredClone(paint) };
    else
      items.unshift({
        id: newId(target),
        kind: target,
        paint: structuredClone(paint),
        opacity: 1,
        blendMode: 'normal',
        visible: true,
      } as (typeof items)[number]);
    return { ...node, appearance: { ...node.appearance, items } };
  };
  return { ...doc, nodes: doc.nodes.map(mapNode) };
}

/** Expand pattern fill to objects: tile copies (artwork snapshot or
 * motif shapes) grouped, replacing the pattern item with solid none. */
export function expandPattern(doc: VectorDocument, nodeId: string): VectorDocument {
  const node = doc.nodes.find((n) => n.id === nodeId);
  if (!node) return doc;
  const item = node.appearance.items.find((i) => i.paint.type === 'pattern');
  if (!item || item.paint.type !== 'pattern') return doc;
  const paint = item.paint;
  const bounds = nodeBounds(node);
  const { width, height } = patternTileSize(paint);
  const children: VectorNode[] = [];
  for (const place of patternPlacements(paint, bounds, 1024)) {
    if (paint.artwork?.length) {
      for (const art of paint.artwork) children.push(translateNode(art, place.x, place.y));
    } else if (paint.background) {
      children.push(motifShape(paint, place.x, place.y, width, height, true));
      children.push(motifShape(paint, place.x, place.y, width, height, false));
    } else {
      children.push(motifShape(paint, place.x, place.y, width, height, false));
    }
  }
  const group = {
    id: newId('group'),
    kind: 'group',
    name: 'Expanded Pattern',
    children,
    appearance: { items: [], opacity: 1 },
    opacity: 1,
    blendMode: 'normal',
    visible: true,
    locked: false,
  } as unknown as VectorNode;
  const cleared = {
    ...node,
    appearance: {
      ...node.appearance,
      items: node.appearance.items.map((i) =>
        i.id === item.id ? { ...i, paint: { type: 'none' } as Paint } : i,
      ),
    },
  };
  return {
    ...doc,
    nodes: doc.nodes.flatMap((n) => (n.id === nodeId ? [cleared, group] : [n])),
  };
}

function motifShape(
  paint: PatternPaint,
  x: number,
  y: number,
  w: number,
  h: number,
  background: boolean,
): VectorNode {
  const color = background ? (paint.background ?? '#ffffff') : paint.foreground;
  const base = {
    id: newId('shape'),
    name: background ? 'Pattern Tile Background' : 'Pattern Motif',
    appearance: {
      items: [
        {
          id: newId('fill'),
          kind: 'fill',
          paint: { type: 'solid', color },
          opacity: 1,
          blendMode: 'normal',
          visible: true,
        },
      ],
      opacity: 1,
    },
    opacity: 1,
    blendMode: 'normal',
    visible: true,
    locked: false,
  };
  if (!background && paint.motif === 'dots') {
    return {
      ...base,
      kind: 'shape',
      shape: 'ellipse',
      x: x + w * 0.22,
      y: y + h * 0.22,
      width: w * 0.56,
      height: h * 0.56,
    } as unknown as VectorNode;
  }
  const inset = background ? 0 : paint.motif === 'stripes' ? 0 : w * 0.1;
  return {
    ...base,
    kind: 'shape',
    shape: 'rect',
    x: x + inset,
    y: y + (background ? 0 : h * 0.1),
    width: background ? w : paint.motif === 'stripes' ? w / 2 : w - inset * 2,
    height: background ? h : h * 0.8,
  } as unknown as VectorNode;
}

export interface PatternLibrary {
  name: string;
  patterns: Array<{ name: string; paint: PatternPaint }>;
}

export function builtinPatternLibraries(): PatternLibrary[] {
  const mk = (name: string, patch: Partial<PatternPaint>) => ({
    name,
    paint: defaultPatternPaint(patch),
  });
  return [
    {
      name: 'Basic Graphics',
      patterns: [
        mk('Dots Grid', { motif: 'dots' }),
        mk('Dots Brick', { motif: 'dots', tileType: 'brick-row' }),
        mk('Stripes', { motif: 'stripes', tileWidth: 16, tileHeight: 16 }),
        mk('Checker', { motif: 'checker', tileWidth: 32, tileHeight: 32 }),
        mk('Crosshatch', { motif: 'crosshatch' }),
        mk('Grid Lines', { motif: 'grid', background: null }),
        mk('Hex Dots', { motif: 'dots', tileType: 'hex-row' }),
        mk('Hex Column Dots', { motif: 'dots', tileType: 'hex-column' }),
      ],
    },
    {
      name: 'Decorative',
      patterns: [
        mk('Navy Dots', { motif: 'dots', foreground: '#1d3557', background: '#f1faee' }),
        mk('Brick Checker', {
          motif: 'checker',
          tileType: 'brick-column',
          foreground: '#9d0208',
          background: '#ffba08',
        }),
      ],
    },
  ];
}

/** Save pattern swatches as a library file payload; open parses it. */
export function exportPatternLibrary(doc: VectorDocument, name = 'Pattern Library'): string {
  const patterns = doc.swatches
    .filter((s) => s.kind === 'pattern' && s.paint?.type === 'pattern')
    .map((s) => ({ name: s.name, paint: s.paint as PatternPaint }));
  return JSON.stringify(
    { format: 'dockflow-pattern-library', version: 1, name, patterns },
    null,
    2,
  );
}

export function importPatternLibrary(
  doc: VectorDocument,
  text: string,
): { document: VectorDocument; added: number } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Pattern library is not valid JSON');
  }
  const raw = parsed as { format?: string; patterns?: unknown[] };
  if (raw.format !== 'dockflow-pattern-library' || !Array.isArray(raw.patterns)) {
    throw new Error('Not a Dockflow pattern library');
  }
  const swatches: Swatch[] = [];
  for (const entry of raw.patterns.slice(0, 256)) {
    const e = entry as { name?: string; paint?: unknown };
    const paint = normalizePaint(e.paint);
    if (paint.type !== 'pattern') continue;
    const swatch = {
      id: newId('swatch'),
      name: typeof e.name === 'string' ? e.name : 'Pattern',
      color: '#808080',
      kind: 'pattern',
      global: true,
      paint: { ...paint, swatchId: undefined },
    } as Swatch;
    (swatch as { paint?: Paint }).paint = {
      ...(swatch as { paint: PatternPaint }).paint,
      swatchId: swatch.id,
    };
    swatches.push(swatch);
  }
  return { document: { ...doc, swatches: [...doc.swatches, ...swatches] }, added: swatches.length };
}
