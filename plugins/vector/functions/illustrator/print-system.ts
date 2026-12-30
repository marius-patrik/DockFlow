import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { nodeBounds, type VectorDocument, type VectorNode } from './model';
import {
  defaultPrintSettings,
  type LinkEntry,
  linkInventory,
  type PrintPage,
  type PrintPlacement,
  type PrintSettings,
  planPrintPages,
  preflight,
  type ResolvedPrintSettings,
  resolvePrintSettings,
  separations,
} from './prepress';

/** Print & prepress depth engine (slice 35, parity §21). Pure functions
 * shared by the Prepress panel, the server procedures (auto-MCP) and the
 * print renderer: junk-tolerant settings normalisation, media presets,
 * screening table, separations report, flattener regions/decision, print
 * presets CRUD + export/import, and Attributes read/write. */

export const MEDIA_PRESETS: { id: string; label: string; width: number; height: number }[] = [
  { id: 'a5', label: 'A5', width: 420, height: 595 },
  { id: 'a4', label: 'A4', width: 595, height: 842 },
  { id: 'a3', label: 'A3', width: 842, height: 1191 },
  { id: 'letter', label: 'Letter', width: 612, height: 792 },
  { id: 'legal', label: 'Legal', width: 612, height: 1008 },
  { id: 'tabloid', label: 'Tabloid', width: 792, height: 1224 },
];

const PLACEMENTS: PrintPlacement[] = [
  'top-left',
  'top-center',
  'top-right',
  'middle-left',
  'center',
  'middle-right',
  'bottom-left',
  'bottom-center',
  'bottom-right',
];

const num = (value: unknown, fallback: number, min: number, max: number): number =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
const bool = (value: unknown, fallback: boolean): boolean =>
  typeof value === 'boolean' ? value : fallback;
const oneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;

/** Junk-tolerant print-settings normalisation: unknown keys dropped,
 * wrong types fall back to defaults, numbers clamped (§21 presets and
 * stored settings from older builds stay valid). */
export function normalizePrintSettings(input: unknown): ResolvedPrintSettings {
  const raw = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
  const defaults = defaultPrintSettings();
  const marks = (typeof raw.marks === 'object' && raw.marks !== null ? raw.marks : {}) as Record<
    string,
    unknown
  >;
  const screening = (
    typeof raw.screening === 'object' && raw.screening !== null ? raw.screening : {}
  ) as Record<string, unknown>;
  return resolvePrintSettings({
    copies: Math.round(num(raw.copies, defaults.copies, 1, 999)),
    collate: bool(raw.collate, defaults.collate),
    reverseOrder: bool(raw.reverseOrder, defaults.reverseOrder),
    range: typeof raw.range === 'string' && raw.range.length <= 200 ? raw.range : defaults.range,
    ignoreArtboards: bool(raw.ignoreArtboards, defaults.ignoreArtboards),
    mediaWidth: num(raw.mediaWidth, defaults.mediaWidth, 50, 10000),
    mediaHeight: num(raw.mediaHeight, defaults.mediaHeight, 50, 10000),
    orientation: oneOf(raw.orientation, ['portrait', 'landscape'], defaults.orientation),
    scaleMode: oneOf(raw.scaleMode, ['fit', 'custom', 'tile'], defaults.scaleMode),
    scalePercent: num(raw.scalePercent, defaults.scalePercent, 1, 1000),
    tileOverlap: num(raw.tileOverlap, defaults.tileOverlap, 0, 500),
    marks: {
      trim: bool(marks.trim, defaults.marks.trim),
      registration: bool(marks.registration, defaults.marks.registration),
      colorBars: bool(marks.colorBars, defaults.marks.colorBars),
      pageInfo: bool(marks.pageInfo, defaults.marks.pageInfo),
    },
    markOffset: num(raw.markOffset, defaults.markOffset, 0, 200),
    useDocumentBleed: bool(raw.useDocumentBleed, defaults.useDocumentBleed),
    output: oneOf(raw.output, ['composite', 'separations'], defaults.output),
    convertSpotToProcess: bool(raw.convertSpotToProcess, defaults.convertSpotToProcess),
    overprint: oneOf(raw.overprint, ['preserve', 'discard', 'simulate'], defaults.overprint),
    flattener: oneOf(raw.flattener, ['high', 'medium', 'low'], defaults.flattener),
    placement: oneOf(raw.placement, PLACEMENTS, defaults.placement),
    placementOffsetX: num(raw.placementOffsetX, 0, -5000, 5000),
    placementOffsetY: num(raw.placementOffsetY, 0, -5000, 5000),
    tileMode: oneOf(raw.tileMode, ['imageable', 'full'], defaults.tileMode),
    imageableMargin: num(raw.imageableMargin, defaults.imageableMargin, 0, 500),
    overprintBlack: bool(raw.overprintBlack, defaults.overprintBlack),
    screening: {
      mode: oneOf(screening.mode, ['host', 'in-rip'], defaults.screening.mode),
      resolutionDpi: num(screening.resolutionDpi, defaults.screening.resolutionDpi, 72, 9600),
      frequencyLpi: num(screening.frequencyLpi, defaults.screening.frequencyLpi, 10, 600),
      angleOffset: num(screening.angleOffset, 0, -180, 180),
      spotFunction: oneOf(
        screening.spotFunction,
        ['round', 'diamond', 'ellipse', 'line', 'square', 'cross'],
        defaults.screening.spotFunction,
      ),
    },
    emulsion: oneOf(raw.emulsion, ['up', 'down'], defaults.emulsion),
    polarity: oneOf(raw.polarity, ['positive', 'negative'], defaults.polarity),
    printerResolutionDpi: num(raw.printerResolutionDpi, defaults.printerResolutionDpi, 72, 9600),
  });
}

export interface ScreeningRow {
  plate: string;
  kind: 'process' | 'spot';
  frequencyLpi: number;
  angle: number;
  spotFunction: string;
  resolutionDpi: number;
  mode: 'host' | 'in-rip';
}

const PROCESS_ANGLES: Record<string, number> = {
  Cyan: 15,
  Magenta: 75,
  Yellow: 0,
  Black: 45,
};

/** Per-plate screening table (§21 Output): standard process angles plus
 * the user offset, spots fanned from 45°. The RIP applies the table;
 * Dockflow reports it with the separations plan. */
export function screeningTable(doc: VectorDocument, input: PrintSettings): ScreeningRow[] {
  const settings = resolvePrintSettings(input);
  const sep = separations(doc, { convertSpotToProcess: settings.convertSpotToProcess });
  let spotIndex = 0;
  return sep.plates.map((plate) => {
    const base =
      plate.kind === 'process' ? (PROCESS_ANGLES[plate.name] ?? 45) : 45 + spotIndex++ * 15;
    return {
      plate: plate.name,
      kind: plate.kind,
      frequencyLpi: settings.screening.frequencyLpi,
      angle: (((base + settings.screening.angleOffset) % 180) + 180) % 180,
      spotFunction: settings.screening.spotFunction,
      resolutionDpi: settings.screening.resolutionDpi,
      mode: settings.screening.mode,
    };
  });
}

/** Separations plan/report (§21): plates honouring convert-spot-to-process,
 * screening table, emulsion/polarity readout (mirrored/negative plates). */
export function separationsReport(doc: VectorDocument, input: PrintSettings) {
  const settings = resolvePrintSettings(input);
  const sep = separations(doc, { convertSpotToProcess: settings.convertSpotToProcess });
  const notes: string[] = [];
  if (settings.convertSpotToProcess)
    notes.push('Spot colours converted to process CMYK; spot plates dropped');
  if (settings.emulsion === 'down') notes.push('Emulsion down: plates mirrored for film output');
  if (settings.polarity === 'negative')
    notes.push('Negative polarity: plates inverted for film output');
  notes.push(
    `Screening ${settings.screening.mode === 'in-rip' ? 'in-RIP' : 'host-based'} at ${settings.screening.frequencyLpi} lpi / ${settings.screening.resolutionDpi} dpi, ${settings.screening.spotFunction} spot (RIP applies the per-plate table)`,
  );
  return {
    plates: sep.plates,
    totalInkMax: sep.totalInkMax,
    spotNames: settings.convertSpotToProcess ? [] : sep.spotNames,
    screening: screeningTable(doc, settings),
    emulsion: settings.emulsion,
    polarity: settings.polarity,
    mirrored: settings.emulsion === 'down',
    negative: settings.polarity === 'negative',
    printerResolutionDpi: settings.printerResolutionDpi,
    notes,
  };
}

export interface FlattenerRegion {
  nodeId: string;
  name: string;
  reasons: string[];
  bounds: { x: number; y: number; width: number; height: number };
  /** 0..100 complexity from reasons + area share; drives the preview list. */
  complexity: number;
  /** Zoom that fits this region in a 320pt preview (Flattener Preview). */
  fitZoom: number;
}

function walkNodes(nodes: VectorNode[], visit: (node: VectorNode) => void): void {
  for (const node of nodes) {
    visit(node);
    if (node.kind === 'group') {
      walkNodes(node.children, visit);
      if (node.opacityMask) walkNodes(node.opacityMask.nodes, visit);
    }
  }
}

/** Flattener Preview regions (§21): objects whose transparency, blend
 * modes or masks force rasterisation when flattening, with bounds and a
 * complexity score for the mini-map list. */
export function flattenerRegions(doc: VectorDocument): FlattenerRegion[] {
  const regions: FlattenerRegion[] = [];
  walkNodes(doc.nodes, (node) => {
    const reasons: string[] = [];
    if (node.appearance.opacity < 1) reasons.push('object opacity');
    if (node.appearance.blendMode && node.appearance.blendMode !== 'normal')
      reasons.push(`blend ${node.appearance.blendMode}`);
    if (node.kind === 'group' && node.opacityMask) reasons.push('opacity mask');
    for (const item of node.appearance.items) {
      if (!item.visible) continue;
      if (item.opacity < 1) reasons.push(`${item.kind} opacity`);
      if (item.blendMode !== 'normal') reasons.push(`${item.kind} blend ${item.blendMode}`);
    }
    if (!reasons.length) return;
    const bounds = nodeBounds(node);
    const area = Math.max(1, bounds.width * bounds.height);
    regions.push({
      nodeId: node.id,
      name: node.name,
      reasons: [...new Set(reasons)],
      bounds,
      complexity: Math.min(100, reasons.length * 20 + Math.round(Math.log10(area) * 8)),
      fitZoom: Math.round((320 / Math.max(bounds.width, bounds.height, 1)) * 100) / 100,
    });
  });
  return regions.sort((a, b) => b.complexity - a.complexity);
}

export const FLATTENER_PPI: Record<PrintSettings['flattener'], number> = {
  low: 72,
  medium: 150,
  high: 300,
};

/** Transparency-flattener decision (§21 Advanced): preset raster
 * resolution, affected regions, and whether this output bakes alpha
 * (PDF/X-1a + separations) or keeps live transparency (composite). */
export function flattenerDecision(
  doc: VectorDocument,
  input: PrintSettings,
  context: { pdfx1a?: boolean | undefined } = {},
) {
  const settings = resolvePrintSettings(input);
  const regions = flattenerRegions(doc);
  const flatten =
    regions.length > 0 && (context.pdfx1a === true || settings.output === 'separations');
  return {
    preset: settings.flattener,
    rasterPpi: FLATTENER_PPI[settings.flattener],
    regions,
    flatten,
    report: regions.length
      ? `Flattener ${settings.flattener} (${FLATTENER_PPI[settings.flattener]} ppi raster): ${regions.length} transparency region(s)${flatten ? ' flattened for this output' : ' kept live for composite output'}`
      : `Flattener ${settings.flattener}: no live transparency to flatten`,
  };
}

/** Print Summary (§21): plan, preflight, plates, links and warnings in
 * one readout for the panel Summary section and MCP agents. */
export function printSummary(doc: VectorDocument, input: PrintSettings) {
  const settings = normalizePrintSettings(input);
  const plan: PrintPage[] = planPrintPages(doc, settings);
  const flight = preflight(doc);
  const links: LinkEntry[] = linkInventory(doc);
  return {
    pages: plan.length,
    plan,
    copies: settings.copies,
    collate: settings.collate,
    output: settings.output,
    media: `${settings.mediaWidth}×${settings.mediaHeight}pt ${settings.orientation}`,
    warnings: flight.issues,
    summary: flight.summary,
    ok: flight.ok,
    links,
    flattener: flattenerDecision(doc, settings),
    separations: separationsReport(doc, settings),
  };
}

export interface PrintPreset {
  id: string;
  name: string;
  settings: ResolvedPrintSettings;
}

const MAX_PRESETS = 100;

/** Junk-tolerant preset list normalisation (stored/imported JSON). */
export function normalizePrintPresets(input: unknown): PrintPreset[] {
  if (!Array.isArray(input)) return [];
  const presets: PrintPreset[] = [];
  const seen = new Set<string>();
  for (const entry of input.slice(0, MAX_PRESETS)) {
    if (typeof entry !== 'object' || entry === null) continue;
    const raw = entry as Record<string, unknown>;
    const name =
      typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 100) : '';
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    presets.push({
      id:
        typeof raw.id === 'string' && raw.id
          ? raw.id.slice(0, 100)
          : `preset-${presets.length + 1}`,
      name,
      settings: normalizePrintSettings(raw.settings),
    });
  }
  return presets;
}

/** Save (insert or replace by name) a print preset (§21). */
export function upsertPrintPreset(
  presets: PrintPreset[],
  name: string,
  settings: PrintSettings,
): PrintPreset[] {
  const trimmed = name.trim().slice(0, 100);
  if (!trimmed) return normalizePrintPresets(presets);
  const existing = presets.find((p) => p.name.toLowerCase() === trimmed.toLowerCase());
  const preset: PrintPreset = {
    id: existing?.id ?? `preset-${Date.now().toString(36)}`,
    name: trimmed,
    settings: normalizePrintSettings(settings),
  };
  return normalizePrintPresets([
    preset,
    ...presets.filter((p) => p.name.toLowerCase() !== trimmed.toLowerCase()),
  ]);
}

export function deletePrintPreset(presets: PrintPreset[], name: string): PrintPreset[] {
  return normalizePrintPresets(
    presets.filter((p) => p.name.toLowerCase() !== name.trim().toLowerCase()),
  );
}

/** Export presets as a JSON envelope; import strict-normalises (§21). */
export function exportPrintPresets(presets: PrintPreset[]): string {
  return JSON.stringify(
    { kind: 'dockflow-print-presets', version: 1, presets: normalizePrintPresets(presets) },
    null,
    2,
  );
}

export function importPrintPresets(json: string): PrintPreset[] {
  try {
    const parsed = JSON.parse(json) as unknown;
    if (Array.isArray(parsed)) return normalizePrintPresets(parsed);
    if (typeof parsed === 'object' && parsed !== null)
      return normalizePrintPresets((parsed as Record<string, unknown>).presets);
  } catch (error) {
    ignoreCaughtError(
      'import print presets',
      error,
      'a non-JSON preset file imports as no presets',
    );
    return [];
  }
  return [];
}

export interface ObjectAttributes {
  nodeId: string;
  name: string;
  kind: VectorNode['kind'];
  /** Per appearance item (fill/stroke rows), panel order. */
  items: { id: string; kind: 'fill' | 'stroke'; overprint: boolean }[];
  knockout: boolean;
  knockoutGroup: boolean;
  hyperlink: string;
  /** Image-map area derives from the hyperlink in web export (§22). */
  imageMap: boolean;
}

function findNode(nodes: VectorNode[], id: string): VectorNode | null {
  for (const node of nodes) {
    if (node.id === id) return node;
    if (node.kind === 'group') {
      const found = findNode(node.children, id);
      if (found) return found;
    }
  }
  return null;
}

/** Attributes panel readout for one object (§21): overprint rows,
 * knockout flags, hyperlink / image-map URL. */
export function readAttributes(doc: VectorDocument, nodeId: string): ObjectAttributes | null {
  const node = findNode(doc.nodes, nodeId);
  if (!node) return null;
  const hyperlink = 'hyperlink' in node ? (node.hyperlink ?? '') : '';
  return {
    nodeId: node.id,
    name: node.name,
    kind: node.kind,
    items: node.appearance.items.map((item) => ({
      id: item.id,
      kind: item.kind,
      overprint: item.overprint === true,
    })),
    knockout: node.appearance.knockout === true,
    knockoutGroup: node.appearance.knockoutGroup === true,
    hyperlink,
    imageMap: hyperlink.length > 0,
  };
}

export interface AttributesPatch {
  /** Set overprint on every fill/stroke item, or one item by id. */
  overprint?: boolean | undefined;
  overprintItemId?: string | undefined;
  knockout?: boolean | undefined;
  knockoutGroup?: boolean | undefined;
  hyperlink?: string | undefined;
}

/** Apply an Attributes patch immutably (§21); unknown ids return the
 * document unchanged. */
export function setAttributes(
  doc: VectorDocument,
  nodeId: string,
  patch: AttributesPatch,
): VectorDocument {
  if (!findNode(doc.nodes, nodeId)) return doc;
  const apply = (node: VectorNode): VectorNode => {
    if (node.kind === 'group' && node.id !== nodeId)
      return { ...node, children: node.children.map(apply) };
    if (node.id !== nodeId) return node;
    const next = {
      ...node,
      appearance: {
        ...node.appearance,
        items: node.appearance.items.map((item) =>
          patch.overprint !== undefined &&
          (patch.overprintItemId === undefined || patch.overprintItemId === item.id)
            ? { ...item, overprint: patch.overprint }
            : item,
        ),
        ...(patch.knockout !== undefined ? { knockout: patch.knockout } : {}),
        ...(patch.knockoutGroup !== undefined ? { knockoutGroup: patch.knockoutGroup } : {}),
      },
    };
    if (patch.hyperlink !== undefined && 'hyperlink' in next)
      return { ...next, hyperlink: patch.hyperlink || undefined } as VectorNode;
    return next as VectorNode;
  };
  return { ...doc, nodes: doc.nodes.map(apply) };
}
