import type {
  Appearance,
  AppearanceItem,
  BrushArtwork,
  BrushKind,
  CharacterStyle,
  ColorGroup,
  GraphicStyle,
  Paint,
  ParagraphStyle,
  StrokeStyle,
  Subpath,
  Swatch,
  Vec,
} from './part-01';
import type {
  Artboard,
  ArtboardPreset,
  BrushDef,
  CompoundShapeOp,
  CompoundShapeSpec,
  LayerComp,
  LayerDef,
  LivePaintEdge,
  LivePaintFace,
  LivePaintGapSize,
  LivePaintSpec,
  SymbolDef,
  VectorDocument,
  VectorNode,
} from './part-02';
import { newId } from './part-02';
import { normalizeAppearance, normalizeNode, shapeToSubpaths } from './part-04';

export const defaultStrokeStyle = (weight = 1.5): StrokeStyle => ({
  weight,
  cap: 'butt',
  join: 'miter',
  miterLimit: 4,
  dash: [],
  dashOffset: 0,
  align: 'center',
  arrowStart: 'none',
  arrowEnd: 'none',
  arrowScale: 1,
});
export const fillItem = (paint: Paint): AppearanceItem => ({
  id: newId('fill'),
  kind: 'fill',
  paint,
  opacity: 1,
  blendMode: 'normal',
  visible: true,
});
export const strokeItem = (paint: Paint, weight = 1.5): AppearanceItem => ({
  id: newId('stroke'),
  kind: 'stroke',
  paint,
  opacity: 1,
  blendMode: 'normal',
  visible: true,
  stroke: defaultStrokeStyle(weight),
});
export const solidPaint = (color: string): Extract<Paint, { type: 'solid' }> => ({
  type: 'solid',
  color,
});
export const defaultAppearance = (): Appearance => ({
  items: [strokeItem(solidPaint('#1c1c1e')), fillItem(solidPaint('#4f8ff7'))],
  opacity: 1,
});
export const DEFAULT_SWATCHES: Swatch[] = (
  [
    ['Black', '#1c1c1e'],
    ['White', '#ffffff'],
    ['Red', '#e03131'],
    ['Orange', '#f08c00'],
    ['Yellow', '#ffd43b'],
    ['Green', '#2f9e44'],
    ['Blue', '#1971c2'],
    ['Violet', '#7048e8'],
    ['Pink', '#e64980'],
    ['Grey', '#868e96'],
  ] as [string, string][]
).map(([name, color]) => ({
  id: `swatch-${name.toLowerCase()}`,
  name,
  color,
  kind: 'process' as const,
  global: false,
}));
export function defaultBrush(kind: BrushKind, name = 'New brush'): BrushDef {
  return {
    id: newId('brush'),
    name,
    kind,
    angle: 45,
    roundness: 25,
    diameter: 12,
    variation: 'fixed',
    variationAmount: 50,
    size: 100,
    spacing: 120,
    scatter: 0,
    rotation: 0,
    rotationRelative: 'path',
    direction: 'left-to-right',
    scaleMode: 'stretch',
    overlap: 'none',
    fit: 'stretch',
    tileScale: 100,
    bristleShape: 'round',
    bristleLength: 100,
    density: 60,
    thickness: 50,
    paintOpacity: 80,
    stiffness: 50,
    colorization: 'tints',
  };
}
export const artworkOf = (subpaths: Subpath[], color: string): BrushArtwork => {
  const pts = subpaths.flatMap((sp) => sp.anchors.map((a) => a.point));
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return {
    subpaths,
    appearance: { items: [fillItem(solidPaint(color))], opacity: 1 },
    width: Math.max(...xs) - Math.min(...xs) || 1,
    height: Math.max(...ys) - Math.min(...ys) || 1,
  };
};
export const starSubpaths = (cx: number, cy: number, r: number): Subpath[] => [
  {
    closed: true,
    anchors: Array.from({ length: 10 }, (_, i) => {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const rad = i % 2 === 0 ? r : r * 0.45;
      return { point: { x: cx + rad * Math.cos(a), y: cy + rad * Math.sin(a) } };
    }),
  },
];
export const circleSubpaths = (cx: number, cy: number, r: number): Subpath[] =>
  shapeToSubpaths({
    kind: 'shape',
    id: 'tmp',
    name: 'circle',
    shape: 'ellipse',
    x: cx - r,
    y: cy - r,
    width: r * 2,
    height: r * 2,
    appearance: defaultAppearance(),
    visible: true,
    locked: false,
  });
/** Built-in brush libraries (§11): artistic, borders, decorative. */
export function builtinBrushes(): BrushDef[] {
  const mk = (kind: BrushKind, name: string, library: string, patch: Partial<BrushDef>) => ({
    ...defaultBrush(kind, name),
    id: `brush-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    builtin: true,
    library,
    ...patch,
  });
  return [
    mk('calligraphic', 'Calligraphic 6pt', 'Artistic', { diameter: 6, angle: 45, roundness: 20 }),
    mk('calligraphic', 'Calligraphic 18pt', 'Artistic', { diameter: 18, angle: 30, roundness: 35 }),
    mk('bristle', 'Bristle Round', 'Artistic', { diameter: 24, density: 70 }),
    mk('bristle', 'Bristle Fan', 'Artistic', {
      diameter: 32,
      bristleShape: 'fan',
      density: 45,
      paintOpacity: 65,
    }),
    mk('scatter', 'Scatter Stars', 'Decorative', {
      artwork: artworkOf(starSubpaths(10, 10, 10), '#f08c00'),
      spacing: 160,
      scatter: 60,
      variation: 'random',
    }),
    mk('scatter', 'Scatter Dots', 'Decorative', {
      artwork: artworkOf(circleSubpaths(6, 6, 6), '#1971c2'),
      spacing: 140,
    }),
    mk('art', 'Art Arrow', 'Decorative', {
      artwork: artworkOf(
        [
          {
            closed: true,
            anchors: [
              { point: { x: 0, y: 8 } },
              { point: { x: 44, y: 8 } },
              { point: { x: 44, y: 2 } },
              { point: { x: 60, y: 12 } },
              { point: { x: 44, y: 22 } },
              { point: { x: 44, y: 16 } },
              { point: { x: 0, y: 16 } },
            ],
          },
        ],
        '#2f9e44',
      ),
    }),
    mk('pattern', 'Pattern Diamonds', 'Borders', {
      artwork: artworkOf(
        [
          {
            closed: true,
            anchors: [
              { point: { x: 10, y: 0 } },
              { point: { x: 20, y: 10 } },
              { point: { x: 10, y: 20 } },
              { point: { x: 0, y: 10 } },
            ],
          },
        ],
        '#7048e8',
      ),
      cornerArtwork: artworkOf(circleSubpaths(10, 10, 7), '#7048e8'),
      startArtwork: artworkOf(circleSubpaths(6, 10, 6), '#e64980'),
      endArtwork: artworkOf(circleSubpaths(6, 10, 6), '#e64980'),
    }),
    mk('pattern', 'Pattern Dots Border', 'Borders', {
      artwork: artworkOf(circleSubpaths(8, 8, 8), '#1c1c1e'),
      fit: 'add-space',
    }),
  ];
}
/** Built-in symbol libraries (§12). */
export function builtinSymbols(): SymbolDef[] {
  const node = (name: string, subpaths: Subpath[], color: string): VectorNode => ({
    kind: 'path',
    id: newId('symbol-node'),
    name,
    subpaths,
    appearance: { items: [fillItem(solidPaint(color))], opacity: 1 },
    visible: true,
    locked: false,
  });
  return [
    {
      id: 'symbol-star',
      name: 'Star',
      kind: 'dynamic',
      exportType: 'graphic',
      registration: 4,
      builtin: true,
      library: 'Decorative',
      nodes: [node('Star', starSubpaths(50, 50, 48), '#f08c00')],
    },
    {
      id: 'symbol-badge',
      name: 'Badge',
      kind: 'static',
      exportType: 'graphic',
      registration: 4,
      builtin: true,
      library: 'Decorative',
      nodes: [
        node('Badge ring', circleSubpaths(50, 50, 48), '#1971c2'),
        node('Badge centre', circleSubpaths(50, 50, 30), '#ffffff'),
        node('Badge star', starSubpaths(50, 50, 24), '#1971c2'),
      ],
    },
    {
      id: 'symbol-arrow',
      name: 'Arrow',
      kind: 'dynamic',
      exportType: 'graphic',
      registration: 3,
      builtin: true,
      library: 'Arrows',
      sliceGuides: { left: 12, right: 28, top: 10, bottom: 10 },
      nodes: [
        node(
          'Arrow',
          [
            {
              closed: true,
              anchors: [
                { point: { x: 0, y: 35 } },
                { point: { x: 62, y: 35 } },
                { point: { x: 62, y: 15 } },
                { point: { x: 100, y: 50 } },
                { point: { x: 62, y: 85 } },
                { point: { x: 62, y: 65 } },
                { point: { x: 0, y: 65 } },
              ],
            },
          ],
          '#2f9e44',
        ),
      ],
    },
  ];
}
export function defaultLayer(id = 'layer-1', name = 'Layer 1'): LayerDef {
  return {
    id,
    name,
    color: '#4f8ff7',
    visible: true,
    locked: false,
    template: false,
    print: true,
    dimImages: 50,
    preview: true,
    outline: false,
  };
}
export function createDocument(name = 'Untitled artwork'): VectorDocument {
  return {
    version: 2,
    name,
    colorMode: 'rgb',
    bleed: { top: 0, right: 0, bottom: 0, left: 0 },
    metadata: {
      title: name,
      author: '',
      description: '',
      keywords: [],
      copyrightStatus: 'unknown',
      copyrightNotice: '',
      copyrightUrl: '',
    },
    artboards: [{ id: 'artboard-1', name: 'Artboard 1', x: 0, y: 0, width: 800, height: 600 }],
    activeArtboardId: 'artboard-1',
    artboardPresets: [],
    layers: [defaultLayer()],
    activeLayerId: 'layer-1',
    layerComps: [],
    pasteRemembersLayers: false,
    nodes: [],
    swatches: structuredClone(DEFAULT_SWATCHES),
    graphicStyles: [],
    characterStyles: [],
    paragraphStyles: [],
    brushes: builtinBrushes(),
    symbols: builtinSymbols(),
    widthProfiles: [],
    rasterEffectsResolution: 300,
    transparencyGrid: { show: false, size: 16, light: '#ffffff', dark: '#cccccc' },
    recentColors: [],
    variables: [],
    dataSets: [],
    actions: [],
    graphs: [],
    dimensions: [],
    perspective: {
      visible: false,
      type: 'two-point',
      horizonY: 300,
      vanishingLeft: { x: -400, y: 300 },
      vanishingRight: { x: 1200, y: 300 },
      vanishingVertical: { x: 400, y: -900 },
      spacing: 50,
      scale: 1,
      viewingAngle: 45,
      viewingDistance: 1000,
      color: '#1971c2',
      opacity: 0.5,
      activePlane: 'left',
      locked: false,
      lockStationPoint: false,
    },
    guides: [],
    savedSelections: [],
    slices: [],
    assets: [],
    exportHistory: [],
    viewPrefs: {
      rulers: false,
      rulerUnit: 'pt',
      rulerOrigin: { x: 0, y: 0 },
      grid: false,
      gridSpacing: 36,
      gridSubdivisions: 4,
      snapToGrid: false,
      snapToPixel: false,
      guidesLocked: false,
      guideColor: '#4dabf7',
      trimView: false,
      outlinePreview: false,
      showArtboardNames: true,
      globalRulers: true,
      viewRotation: 0,
      selectionTolerance: 3,
      objectSelectionByPathOnly: false,
      highlightAnchorsOnHover: true,
      scaleStrokesAndEffects: false,
      usePreviewBounds: false,
      gridColor: '#adb5bd',
      gridInFront: false,
      guideStyle: 'solid',
      pixelPreview: false,
      alignNewObjectsToPixelGrid: false,
      presentationMode: false,
      previewMode: 'gpu',
      animatedZoom: true,
      scrubbyZoom: true,
    },
  };
}
/** Migrate a slice-1 (version 1) document or partial input to version 2. */
export function normalizeDocument(input: unknown): VectorDocument {
  const raw = (input ?? {}) as Record<string, unknown>;
  const doc = createDocument(typeof raw.name === 'string' ? raw.name : 'Untitled artwork');
  if (Array.isArray(raw.artboards) && raw.artboards.length > 0) {
    doc.artboards = (raw.artboards as Artboard[]).map((board, index) => ({
      ...board,
      id: board.id ?? `artboard-${index + 1}`,
      name: board.name ?? `Artboard ${index + 1}`,
      width: Math.max(1, board.width || 800),
      height: Math.max(1, board.height || 600),
    }));
  }
  doc.activeArtboardId =
    typeof raw.activeArtboardId === 'string' &&
    doc.artboards.some((b) => b.id === raw.activeArtboardId)
      ? raw.activeArtboardId
      : (doc.artboards[0]?.id ?? 'artboard-1');
  if (Array.isArray(raw.artboardPresets))
    doc.artboardPresets = raw.artboardPresets as ArtboardPreset[];
  if (Array.isArray(raw.layers) && raw.layers.length > 0)
    doc.layers = (raw.layers as LayerDef[]).map((layer, index) => ({
      ...defaultLayer(layer.id ?? `layer-${index + 1}`, layer.name ?? `Layer ${index + 1}`),
      ...layer,
    }));
  doc.activeLayerId =
    typeof raw.activeLayerId === 'string' && doc.layers.some((l) => l.id === raw.activeLayerId)
      ? raw.activeLayerId
      : (doc.layers[0]?.id ?? 'layer-1');
  if (Array.isArray(raw.layerComps)) doc.layerComps = raw.layerComps as LayerComp[];
  doc.pasteRemembersLayers = raw.pasteRemembersLayers === true;
  if (Array.isArray(raw.swatches)) {
    const modes = ['cmyk', 'rgb', 'hsb', 'web', 'lab', 'grayscale'];
    const seenIds = new Set<string>();
    doc.swatches = (raw.swatches as Swatch[])
      .filter((s) => s && typeof s.name === 'string' && typeof s.color === 'string')
      .map((s, index) => {
        let id = typeof s.id === 'string' && s.id ? s.id : `swatch-${index + 1}`;
        while (seenIds.has(id)) id = `${id}-2`;
        seenIds.add(id);
        const numbers = (v: unknown): number[] | undefined =>
          Array.isArray(v) && v.every((n) => typeof n === 'number' && Number.isFinite(n))
            ? (v as number[]).slice(0, 4)
            : undefined;
        return {
          ...s,
          id,
          kind: ['process', 'spot', 'gradient', 'pattern'].includes(s.kind) ? s.kind : 'process',
          global: s.global === true,
          colorMode: modes.includes(s.colorMode ?? '') ? s.colorMode : undefined,
          values: numbers(s.values),
          alternate:
            s.alternate &&
            (s.alternate.mode === 'lab' || s.alternate.mode === 'cmyk') &&
            numbers(s.alternate.values)
              ? { mode: s.alternate.mode, values: numbers(s.alternate.values) as number[] }
              : undefined,
          tint:
            typeof s.tint === 'number' && Number.isFinite(s.tint)
              ? Math.min(100, Math.max(0, s.tint))
              : undefined,
        } as Swatch;
      });
    const ids = new Set(doc.swatches.map((s) => s.id));
    for (const s of doc.swatches) if (s.tintOf && !ids.has(s.tintOf)) s.tintOf = undefined;
  }
  if (Array.isArray(raw.colorGroups)) {
    const ids = new Set(doc.swatches.map((s) => s.id));
    doc.colorGroups = (raw.colorGroups as ColorGroup[])
      .filter((g) => g && typeof g.name === 'string')
      .map((g, index) => ({
        id: typeof g.id === 'string' && g.id ? g.id : `color-group-${index + 1}`,
        name: g.name,
        swatchIds: Array.isArray(g.swatchIds)
          ? g.swatchIds.filter((id) => typeof id === 'string' && ids.has(id))
          : [],
        harmony: typeof g.harmony === 'string' ? g.harmony : undefined,
      }));
  }
  if (Array.isArray(raw.persistentSwatchLibraries))
    doc.persistentSwatchLibraries = raw.persistentSwatchLibraries.filter(
      (n): n is string => typeof n === 'string',
    );
  if (Array.isArray(raw.graphicStyles))
    doc.graphicStyles = (raw.graphicStyles as GraphicStyle[]).map((style) => ({
      ...style,
      appearance: normalizeAppearance(style.appearance),
    }));
  if (raw.defaultAppearance && typeof raw.defaultAppearance === 'object')
    doc.defaultAppearance = normalizeAppearance(raw.defaultAppearance);
  if (Array.isArray(raw.characterStyles))
    doc.characterStyles = raw.characterStyles as CharacterStyle[];
  if (Array.isArray(raw.paragraphStyles))
    doc.paragraphStyles = raw.paragraphStyles as ParagraphStyle[];
  if (Array.isArray(raw.recentColors)) doc.recentColors = raw.recentColors as string[];
  // Slice-5 collections: absent (older document) keeps the built-in
  // libraries; a present array is respected exactly, deletions included.
  if (Array.isArray(raw.brushes))
    doc.brushes = (raw.brushes as BrushDef[]).map((b) => ({
      ...defaultBrush(b.kind, b.name),
      ...b,
    }));
  if (Array.isArray(raw.symbols)) doc.symbols = raw.symbols as SymbolDef[];
  if (Array.isArray(raw.widthProfiles))
    doc.widthProfiles = raw.widthProfiles as VectorDocument['widthProfiles'];
  if (raw.colorMode === 'cmyk' || raw.colorMode === 'rgb') doc.colorMode = raw.colorMode;
  if (raw.bleed && typeof raw.bleed === 'object') {
    const bleed = raw.bleed as Record<string, unknown>;
    for (const side of ['top', 'right', 'bottom', 'left'] as const) {
      const value = bleed[side];
      if (typeof value === 'number' && Number.isFinite(value))
        doc.bleed[side] = Math.min(2000, Math.max(0, value));
    }
  }
  if (raw.metadata && typeof raw.metadata === 'object') {
    const meta = raw.metadata as Record<string, unknown>;
    for (const key of [
      'title',
      'author',
      'description',
      'copyrightNotice',
      'copyrightUrl',
    ] as const) {
      if (typeof meta[key] === 'string') doc.metadata[key] = meta[key] as string;
    }
    if (Array.isArray(meta.keywords))
      doc.metadata.keywords = meta.keywords.filter((k): k is string => typeof k === 'string');
    if (
      meta.copyrightStatus === 'copyrighted' ||
      meta.copyrightStatus === 'public-domain' ||
      meta.copyrightStatus === 'unknown'
    )
      doc.metadata.copyrightStatus = meta.copyrightStatus;
  }
  if (typeof raw.rasterEffectsResolution === 'number')
    doc.rasterEffectsResolution = raw.rasterEffectsResolution;
  if (raw.transparencyGrid && typeof raw.transparencyGrid === 'object')
    doc.transparencyGrid = { ...doc.transparencyGrid, ...(raw.transparencyGrid as object) };
  for (const key of [
    'variables',
    'dataSets',
    'actions',
    'graphs',
    'dimensions',
    'guides',
    'savedSelections',
    'slices',
    'assets',
    'exportHistory',
  ] as const) {
    if (Array.isArray(raw[key])) doc[key] = raw[key] as never;
  }
  if (raw.perspective && typeof raw.perspective === 'object')
    doc.perspective = { ...doc.perspective, ...(raw.perspective as object) };
  if (raw.viewPrefs && typeof raw.viewPrefs === 'object')
    doc.viewPrefs = { ...doc.viewPrefs, ...(raw.viewPrefs as object) };
  const nodes = Array.isArray(raw.nodes) ? (raw.nodes as VectorNode[]) : [];
  doc.nodes = nodes.map((node) => {
    const normalized = normalizeNode(node);
    return normalized.layerId && doc.layers.some((l) => l.id === normalized.layerId)
      ? normalized
      : { ...normalized, layerId: doc.activeLayerId };
  });
  doc.symbols = doc.symbols.map((s) => ({ ...s, nodes: (s.nodes ?? []).map(normalizeNode) }));
  return doc;
}
/** Junk-repair a stored compound-shape spec; undefined when absent. */
export function normalizeCompoundShape(input: unknown): CompoundShapeSpec | undefined {
  if (!input || typeof input !== 'object') return undefined;
  const raw = input as Record<string, unknown>;
  const ops: CompoundShapeOp[] = ['unite', 'minusFront', 'minusBack', 'intersect', 'exclude'];
  const op = ops.includes(raw.op as CompoundShapeOp) ? (raw.op as CompoundShapeOp) : 'unite';
  const rings: Vec[][] = (Array.isArray(raw.rings) ? raw.rings : [])
    .slice(0, 4096)
    .flatMap((ring) => {
      const points = (Array.isArray(ring) ? ring : []).slice(0, 20000).flatMap((p) => {
        const v = p as { x?: unknown; y?: unknown } | null;
        return v && Number.isFinite(v.x) && Number.isFinite(v.y)
          ? [{ x: v.x as number, y: v.y as number }]
          : [];
      });
      return points.length >= 3 ? [points] : [];
    });
  return { op, rings };
}
/** Junk-repair a stored Live Paint spec; undefined when absent/invalid. */
export function normalizeLivePaint(input: unknown): LivePaintSpec | undefined {
  if (!input || typeof input !== 'object') return undefined;
  const raw = input as Record<string, unknown>;
  const gapSize: LivePaintGapSize =
    raw.gapSize === 'small' || raw.gapSize === 'medium' || raw.gapSize === 'large'
      ? raw.gapSize
      : 'custom';
  const gap = Math.min(500, Math.max(0, Number(raw.gap) || 0));
  const vec = (v: unknown): Vec | null => {
    const p = v as { x?: unknown | undefined; y?: unknown } | null;
    return p && Number.isFinite(p.x) && Number.isFinite(p.y)
      ? { x: p.x as number, y: p.y as number }
      : null;
  };
  const faces: LivePaintFace[] = (Array.isArray(raw.faces) ? raw.faces : [])
    .slice(0, 4096)
    .flatMap((f, i) => {
      const face = f as Record<string, unknown>;
      const rings = (Array.isArray(face.rings) ? face.rings : [])
        .map((ring) =>
          (Array.isArray(ring) ? ring : []).flatMap((p) => {
            const v = vec(p);
            return v ? [v] : [];
          }),
        )
        .filter((ring) => ring.length >= 3);
      if (!rings.length) return [];
      return [
        {
          id: typeof face.id === 'string' ? face.id : `face-${i + 1}`,
          rings,
          fill: (face.fill as Paint | null) ?? null,
        },
      ];
    });
  const edges: LivePaintEdge[] = (Array.isArray(raw.edges) ? raw.edges : [])
    .slice(0, 8192)
    .flatMap((e, i) => {
      const edge = e as Record<string, unknown>;
      const points = (Array.isArray(edge.points) ? edge.points : []).flatMap((p) => {
        const v = vec(p);
        return v ? [v] : [];
      });
      if (points.length < 2) return [];
      return [
        {
          id: typeof edge.id === 'string' ? edge.id : `edge-${i + 1}`,
          points,
          stroke: (edge.stroke as Paint | null) ?? null,
          weight: Math.min(500, Math.max(0.1, Number(edge.weight) || 1.5)),
        },
      ];
    });
  return { gapSize, gap, faces, edges };
}
