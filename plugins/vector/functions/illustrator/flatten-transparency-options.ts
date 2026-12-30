/**
 * Flatten Transparency dialog options + plan engine (parity §6/§16,
 * PLAN row 40): the Object > Flatten Transparency fields — preset,
 * raster/vector balance, line-art/text resolution, gradient/mesh
 * resolution, convert text/strokes to outlines, clip complex regions —
 * resolved and validated, then applied to the transparency regions
 * `flattenerRegions` already detects (print-system, §21 preview) to
 * produce an exact per-region plan: preserved as vector or rasterised,
 * at which resolution, to how many pixels/bytes, clipped or not.
 * Pure, shared client/server. Nothing here fabricates pixels or
 * rewrites artwork: the existing vector flatten (`masks.ts`) and the
 * renderer consume the plan. Degenerate requests (unknown/locked
 * selection, out-of-range balance/resolutions) refuse by name instead
 * of silently clamping.
 */
import type {
  VectorDocument,
  VectorNode,
} from './model';
import { flattenerRegions } from './print-system';
export type FlattenPresetId = 'high' | 'medium' | 'low';

export interface FlattenOptions {
  /** 0 = rasterise everything affected, 100 = preserve vectors. */
  rasterVectorBalance: number;
  /** Resolution for line art and text regions, ppi. */
  lineArtTextPpi: number;
  /** Resolution for gradient/mesh regions, ppi. */
  gradientMeshPpi: number;
  convertTextToOutlines: boolean;
  convertStrokesToOutlines: boolean;
  clipComplexRegions: boolean;
}

export interface FlattenPreset extends FlattenOptions {
  id: FlattenPresetId;
  label: string;
}

/** The dialog's presets (Illustrator High/Medium/Low Resolution). */
export const FLATTEN_PRESETS: readonly FlattenPreset[] = [
  {
    id: 'high',
    label: 'High Resolution',
    rasterVectorBalance: 100,
    lineArtTextPpi: 1200,
    gradientMeshPpi: 300,
    convertTextToOutlines: false,
    convertStrokesToOutlines: false,
    clipComplexRegions: true,
  },
  {
    id: 'medium',
    label: 'Medium Resolution',
    rasterVectorBalance: 75,
    lineArtTextPpi: 300,
    gradientMeshPpi: 150,
    convertTextToOutlines: false,
    convertStrokesToOutlines: false,
    clipComplexRegions: true,
  },
  {
    id: 'low',
    label: 'Low Resolution',
    rasterVectorBalance: 0,
    lineArtTextPpi: 150,
    gradientMeshPpi: 72,
    convertTextToOutlines: false,
    convertStrokesToOutlines: false,
    clipComplexRegions: true,
  },
];

export const FLATTEN_MIN_PPI = 1;
export const FLATTEN_MAX_PPI = 2400;
/** Regions at/above this complexity count as "complex" for clipping. */
export const FLATTEN_COMPLEX_THRESHOLD = 80;

export type FlattenRefusal =
  | 'unknown-node'
  | 'selection-locked'
  | 'invalid-balance'
  | 'invalid-line-art-resolution'
  | 'invalid-gradient-resolution';

export interface ResolvedFlattenOptions extends FlattenOptions {
  /** The preset the fields exactly match, or 'custom' once edited. */
  preset: FlattenPresetId | 'custom';
  warnings: string[];
}

export type FlattenOptionsResult =
  | { ok: true; options: ResolvedFlattenOptions }
  | { ok: false; refusal: FlattenRefusal; detail: string };

function refuse(refusal: FlattenRefusal, detail: string): FlattenOptionsResult {
  return { ok: false, refusal, detail };
}

function validPpi(value: number): boolean {
  return Number.isFinite(value) && value >= FLATTEN_MIN_PPI && value <= FLATTEN_MAX_PPI;
}

/**
 * Resolve dialog fields: start from a preset (default High), apply the
 * caller's overrides, validate every field, and report whether the
 * result still matches a named preset or has become Custom — the
 * dialog's preset dropdown behaviour.
 */
export function resolveFlattenOptions(
  input: { preset?: FlattenPresetId | undefined } & Partial<FlattenOptions> = {},
): FlattenOptionsResult {
  const base = FLATTEN_PRESETS.find((p) => p.id === (input.preset ?? 'high'));
  if (!base) return refuse('invalid-balance', `Unknown flatten preset: ${String(input.preset)}`);
  const fields: FlattenOptions = {
    rasterVectorBalance: input.rasterVectorBalance ?? base.rasterVectorBalance,
    lineArtTextPpi: input.lineArtTextPpi ?? base.lineArtTextPpi,
    gradientMeshPpi: input.gradientMeshPpi ?? base.gradientMeshPpi,
    convertTextToOutlines: input.convertTextToOutlines ?? base.convertTextToOutlines,
    convertStrokesToOutlines: input.convertStrokesToOutlines ?? base.convertStrokesToOutlines,
    clipComplexRegions: input.clipComplexRegions ?? base.clipComplexRegions,
  };
  if (
    !Number.isFinite(fields.rasterVectorBalance) ||
    fields.rasterVectorBalance < 0 ||
    fields.rasterVectorBalance > 100
  ) {
    return refuse(
      'invalid-balance',
      `Raster/vector balance must be 0–100, got ${fields.rasterVectorBalance}.`,
    );
  }
  if (!validPpi(fields.lineArtTextPpi)) {
    return refuse(
      'invalid-line-art-resolution',
      `Line art/text resolution must be ${FLATTEN_MIN_PPI}–${FLATTEN_MAX_PPI} ppi, got ${fields.lineArtTextPpi}.`,
    );
  }
  if (!validPpi(fields.gradientMeshPpi)) {
    return refuse(
      'invalid-gradient-resolution',
      `Gradient/mesh resolution must be ${FLATTEN_MIN_PPI}–${FLATTEN_MAX_PPI} ppi, got ${fields.gradientMeshPpi}.`,
    );
  }
  const warnings: string[] = [];
  if (fields.gradientMeshPpi > fields.lineArtTextPpi) {
    warnings.push(
      'Gradient/mesh resolution exceeds line art/text resolution; gradient regions will render finer than line art.',
    );
  }
  if (fields.rasterVectorBalance === 0) {
    warnings.push('Balance 0 rasterises every transparency region, including text and line art.');
  }
  const matched = FLATTEN_PRESETS.find(
    (p) =>
      p.rasterVectorBalance === fields.rasterVectorBalance &&
      p.lineArtTextPpi === fields.lineArtTextPpi &&
      p.gradientMeshPpi === fields.gradientMeshPpi &&
      p.convertTextToOutlines === fields.convertTextToOutlines &&
      p.convertStrokesToOutlines === fields.convertStrokesToOutlines &&
      p.clipComplexRegions === fields.clipComplexRegions,
  );
  return { ok: true, options: { ...fields, preset: matched?.id ?? 'custom', warnings } };
}

export interface FlattenRegionPlan {
  nodeId: string;
  name: string;
  reasons: string[];
  bounds: { x: number; y: number; width: number; height: number };
  complexity: number;
  treatment: 'vector' | 'raster';
  /** Which resolution field governs a raster region. */
  resolutionKind: 'line-art-text' | 'gradient-mesh';
  resolutionPpi: number;
  /** Raster output size; 0×0 for vector-preserved regions. */
  pixelWidth: number;
  pixelHeight: number;
  /** Uncompressed RGBA estimate; 0 for vector-preserved regions. */
  estimatedBytes: number;
  /** Clip the raster to the complex region instead of its bbox. */
  clipToRegion: boolean;
}

export interface FlattenPlan {
  options: ResolvedFlattenOptions;
  regions: FlattenRegionPlan[];
  vectorRegionCount: number;
  rasterRegionCount: number;
  totalRasterPixels: number;
  totalEstimatedBytes: number;
  /** Text nodes converted to outlines (empty unless the toggle is on). */
  textToOutlineIds: string[];
  /** Nodes whose strokes convert to outlines (toggle-gated). */
  strokesToOutlineIds: string[];
  warnings: string[];
}

export type FlattenPlanResult =
  { ok: true; plan: FlattenPlan } | { ok: false; refusal: FlattenRefusal; detail: string };

function walk(nodes: readonly VectorNode[], visit: (node: VectorNode) => void): void {
  for (const node of nodes) {
    visit(node);
    if (node.kind === 'group') {
      walk(node.children, visit);
      if (node.opacityMask) walk(node.opacityMask.nodes, visit);
    }
  }
}

function hasGradientPaint(node: VectorNode): boolean {
  return node.appearance.items.some((item) => item.visible && item.paint.type === 'gradient');
}

function hasVisibleStroke(node: VectorNode): boolean {
  return node.appearance.items.some(
    (item) => item.visible && item.kind === 'stroke' && item.paint.type !== 'none',
  );
}

/**
 * Plan a Flatten Transparency run. With `ids`, only transparency
 * regions inside the selected top-level subtrees are planned (the
 * dialog acts on the selection; empty/absent = whole document).
 * A region rasterises when its complexity exceeds the balance, so
 * balance 100 preserves every region as vector and balance 0
 * rasterises all of them — monotonic in between.
 */
export function planFlattenTransparency(
  doc: VectorDocument,
  ids: readonly string[] = [],
  input: { preset?: FlattenPresetId | undefined } & Partial<FlattenOptions> = {},
): FlattenPlanResult {
  const resolved = resolveFlattenOptions(input);
  if (!resolved.ok) return resolved;
  const options = resolved.options;

  const byId = new Map<string, VectorNode>();
  walk(doc.nodes, (node) => byId.set(node.id, node));

  let scope: Set<string> | null = null;
  if (ids.length > 0) {
    scope = new Set<string>();
    for (const id of ids) {
      const node = doc.nodes.find((n) => n.id === id);
      if (!node) {
        return { ok: false, refusal: 'unknown-node', detail: `No top-level object: ${id}` };
      }
      if (node.locked) {
        return {
          ok: false,
          refusal: 'selection-locked',
          detail: `Selection includes locked object: ${node.name}`,
        };
      }
      walk([node], (n) => scope?.add(n.id));
    }
  }

  const regions: FlattenRegionPlan[] = flattenerRegions(doc)
    .filter((region) => scope === null || scope.has(region.nodeId))
    .map((region) => {
      const node = byId.get(region.nodeId);
      const gradient = node !== undefined && hasGradientPaint(node);
      const resolutionKind = gradient ? 'gradient-mesh' : 'line-art-text';
      const resolutionPpi = gradient ? options.gradientMeshPpi : options.lineArtTextPpi;
      const treatment: 'vector' | 'raster' =
        region.complexity > options.rasterVectorBalance ? 'raster' : 'vector';
      const scale = resolutionPpi / 72;
      const pixelWidth =
        treatment === 'raster' ? Math.max(1, Math.ceil(region.bounds.width * scale - 1e-9)) : 0;
      const pixelHeight =
        treatment === 'raster' ? Math.max(1, Math.ceil(region.bounds.height * scale - 1e-9)) : 0;
      return {
        nodeId: region.nodeId,
        name: region.name,
        reasons: region.reasons,
        bounds: region.bounds,
        complexity: region.complexity,
        treatment,
        resolutionKind,
        resolutionPpi,
        pixelWidth,
        pixelHeight,
        estimatedBytes: pixelWidth * pixelHeight * 4,
        clipToRegion:
          treatment === 'raster' &&
          options.clipComplexRegions &&
          region.complexity >= FLATTEN_COMPLEX_THRESHOLD,
      };
    });

  const inScope = (node: VectorNode): boolean => scope === null || scope.has(node.id);
  const textToOutlineIds: string[] = [];
  const strokesToOutlineIds: string[] = [];
  if (options.convertTextToOutlines || options.convertStrokesToOutlines) {
    walk(doc.nodes, (node) => {
      if (!inScope(node) || !node.visible) return;
      if (options.convertTextToOutlines && node.kind === 'text') textToOutlineIds.push(node.id);
      if (options.convertStrokesToOutlines && hasVisibleStroke(node)) {
        strokesToOutlineIds.push(node.id);
      }
    });
  }

  const warnings = [...options.warnings];
  if (regions.length === 0) {
    warnings.push('No live transparency in scope; flattening changes nothing.');
  }
  const raster = regions.filter((r) => r.treatment === 'raster');
  return {
    ok: true,
    plan: {
      options,
      regions,
      vectorRegionCount: regions.length - raster.length,
      rasterRegionCount: raster.length,
      totalRasterPixels: raster.reduce((sum, r) => sum + r.pixelWidth * r.pixelHeight, 0),
      totalEstimatedBytes: raster.reduce((sum, r) => sum + r.estimatedBytes, 0),
      textToOutlineIds,
      strokesToOutlineIds,
      warnings,
    },
  };
}
