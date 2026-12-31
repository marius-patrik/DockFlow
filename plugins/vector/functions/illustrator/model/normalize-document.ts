import { createDocument } from './create-document';
import { defaultBrush } from './default-brush';
import { defaultLayer } from './default-layer';
import type {
  Artboard,
  ArtboardPreset,
  BrushDef,
  LayerComp,
  LayerDef,
  SymbolDef,
  VectorDocument,
  VectorNode,
} from './model-entities';
import type {
  CharacterStyle,
  ColorGroup,
  GraphicStyle,
  ParagraphStyle,
  Swatch,
} from './model-types';
import { normalizeAppearance } from './normalize-appearance';
import { normalizeNode } from './normalize-node';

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
