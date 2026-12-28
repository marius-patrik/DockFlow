import type { CadDesign } from '../cad-types';
import { CAD_COMMANDS, defaultCustomisation, normalizeCustomisation } from './customisation';
import type { CadVec3 } from './viewport-types';

/**
 * CAD viewport interaction depth (Fusion parity §2 remainder, slice 35;
 * contract docs/plans/cad-viewport-interaction.md): close-design prompt,
 * exploded view, lasso/paint selection, hover pre-highlight + tooltip,
 * curvature/zebra/undercut inspection, browser tree + tree ops, marking
 * menu / shortcut bar / command search over the §17 catalogue, and the
 * honest SpaceMouse support status. Pure functions; server procedures in
 * cad-viewport.ts expose them (auto-MCP), the panel renders results.
 */

// --- Close design (§1) -----------------------------------------------------

export type CadCloseChoice = 'save' | 'discard' | 'cancel';

export function closeDesignDecision(input: {
  dirty: boolean;
  autosaveEnabled: boolean;
}): { prompt: boolean; choices: CadCloseChoice[]; defaultChoice: CadCloseChoice } {
export function closeDesignDecision(input: { dirty: boolean; autosaveEnabled: boolean }): {
  prompt: boolean;
  choices: CadCloseChoice[];
  defaultChoice: CadCloseChoice;
} {
  if (!input.dirty) return { prompt: false, choices: ['discard'], defaultChoice: 'discard' };
  return {
    prompt: true,
    choices: ['save', 'discard', 'cancel'],
    defaultChoice: input.autosaveEnabled ? 'save' : 'cancel',
  };
}

export function applyCloseChoice(
  choice: CadCloseChoice,
  dirty: boolean,
): { close: boolean; saveFirst: boolean } {
  if (choice === 'cancel') return { close: false, saveFirst: false };
  return { close: true, saveFirst: choice === 'save' && dirty };
}

// --- Lasso / paint selection ----------------------------------------------

export interface CadProjectedEntity {
  id: string;
  x: number;
  y: number;
}

export function pointInPolygon(
  point: { x: number; y: number },
  polygon: Array<{ x: number; y: number }>,
): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i] as { x: number; y: number };
    const b = polygon[j] as { x: number; y: number };
    if (
      a.y > point.y !== b.y > point.y &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x
    ) {
      inside = !inside;
    }
  }
  return inside;
}

export function lassoSelect(
  entities: CadProjectedEntity[],
  polygon: Array<{ x: number; y: number }>,
  current: string[] = [],
  mode: 'replace' | 'add' | 'remove' = 'replace',
): string[] {
  const hit = entities.filter((entity) => pointInPolygon(entity, polygon)).map((e) => e.id);
  return mergeSelection(current, hit, mode);
}

function distanceToSegment(
  p: { x: number; y: number },
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq));
  const t =
    lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function paintSelect(
  entities: CadProjectedEntity[],
  stroke: Array<{ x: number; y: number }>,
  radius: number,
  current: string[] = [],
  mode: 'replace' | 'add' | 'remove' = 'add',
): string[] {
  if (stroke.length === 0 || radius < 0) return mergeSelection(current, [], mode);
  const hit = entities
    .filter((entity) =>
      stroke.length === 1
        ? Math.hypot(entity.x - (stroke[0]?.x ?? 0), entity.y - (stroke[0]?.y ?? 0)) <= radius
        : stroke.some(
            (point, i) =>
              i > 0 &&
              distanceToSegment(entity, stroke[i - 1] as { x: number; y: number }, point) <= radius,
          ),
    )
    .map((entity) => entity.id);
  return mergeSelection(current, hit, mode);
}

function mergeSelection(current: string[], hit: string[], mode: 'replace' | 'add' | 'remove'): string[] {
function mergeSelection(
  current: string[],
  hit: string[],
  mode: 'replace' | 'add' | 'remove',
): string[] {
  if (mode === 'replace') return [...new Set(hit)];
  if (mode === 'add') return [...new Set([...current, ...hit])];
  const remove = new Set(hit);
  return current.filter((id) => !remove.has(id));
}

// --- Hover pre-highlight + tooltip ----------------------------------------

export interface CadHoverEntity {
  id: string;
  kind: 'body' | 'face' | 'edge' | 'vertex' | 'sketch' | 'component' | 'joint';
  name?: string;
  featureId?: string;
  featureName?: string;
}

export function hoverTooltip(entity: CadHoverEntity): {
  title: string;
  lines: string[];
  preHighlightId: string;
} {
  const title = entity.name?.trim() || entity.id;
  const lines = [`${entity.kind}: ${title}`];
  if (entity.featureName || entity.featureId) {
    lines.push(`feature: ${entity.featureName ?? entity.featureId}`);
  }
  return { title, lines, preHighlightId: entity.id };
}

// --- Exploded view ---------------------------------------------------------

export function explodedOffsets(
  components: Array<{ id: string; centre: CadVec3 }>,
  factor: number,
  manual: Record<string, CadVec3> = {},
): Record<string, CadVec3> {
  const offsets: Record<string, CadVec3> = {};
  if (components.length === 0) return offsets;
  const centroid: CadVec3 = [0, 0, 0];
  for (const component of components) {
    centroid[0] += component.centre[0] / components.length;
    centroid[1] += component.centre[1] / components.length;
    centroid[2] += component.centre[2] / components.length;
  }
  for (const component of components) {
    const override = manual[component.id];
    offsets[component.id] = override
      ? [...override]
      : [
          (component.centre[0] - centroid[0]) * factor,
          (component.centre[1] - centroid[1]) * factor,
          (component.centre[2] - centroid[2]) * factor,
        ];
  }
  return offsets;
}

// --- Curvature / zebra / undercut inspection ------------------------------

function faceNormal(positions: number[], a: number, b: number, c: number): CadVec3 {
  const pa = [positions[a * 3] ?? 0, positions[a * 3 + 1] ?? 0, positions[a * 3 + 2] ?? 0];
  const pb = [positions[b * 3] ?? 0, positions[b * 3 + 1] ?? 0, positions[b * 3 + 2] ?? 0];
  const pc = [positions[c * 3] ?? 0, positions[c * 3 + 1] ?? 0, positions[c * 3 + 2] ?? 0];
  const u = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]];
  const v = [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]];
  const n: CadVec3 = [
    (u[1] ?? 0) * (v[2] ?? 0) - (u[2] ?? 0) * (v[1] ?? 0),
    (u[2] ?? 0) * (v[0] ?? 0) - (u[0] ?? 0) * (v[2] ?? 0),
    (u[0] ?? 0) * (v[1] ?? 0) - (u[1] ?? 0) * (v[0] ?? 0),
  ];
  const length = Math.hypot(n[0], n[1], n[2]);
  return length === 0 ? [0, 0, 0] : [n[0] / length, n[1] / length, n[2] / length];
}

/** Per-vertex mean-curvature magnitude via angle deficit (radians). */
export function vertexCurvature(positions: number[], indices: number[]): number[] {
  const vertexCount = Math.floor(positions.length / 3);
  const angleSum = new Array<number>(vertexCount).fill(0);
  const cornerAngle = (at: number, p: number, q: number): number => {
    const a = [0, 1, 2].map((axis) => (positions[p * 3 + axis] ?? 0) - (positions[at * 3 + axis] ?? 0));
    const b = [0, 1, 2].map((axis) => (positions[q * 3 + axis] ?? 0) - (positions[at * 3 + axis] ?? 0));
    const la = Math.hypot(a[0] ?? 0, a[1] ?? 0, a[2] ?? 0);
    const lb = Math.hypot(b[0] ?? 0, b[1] ?? 0, b[2] ?? 0);
    if (la === 0 || lb === 0) return 0;
    const cos = ((a[0] ?? 0) * (b[0] ?? 0) + (a[1] ?? 0) * (b[1] ?? 0) + (a[2] ?? 0) * (b[2] ?? 0)) / (la * lb);
    const a = [0, 1, 2].map(
      (axis) => (positions[p * 3 + axis] ?? 0) - (positions[at * 3 + axis] ?? 0),
    );
    const b = [0, 1, 2].map(
      (axis) => (positions[q * 3 + axis] ?? 0) - (positions[at * 3 + axis] ?? 0),
    const cos =
      ((a[0] ?? 0) * (b[0] ?? 0) + (a[1] ?? 0) * (b[1] ?? 0) + (a[2] ?? 0) * (b[2] ?? 0)) /
      (la * lb);
    return Math.acos(Math.max(-1, Math.min(1, cos)));
  };
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const [a, b, c] = [indices[i] ?? 0, indices[i + 1] ?? 0, indices[i + 2] ?? 0];
    if (a < vertexCount) angleSum[a] = (angleSum[a] ?? 0) + cornerAngle(a, b, c);
    if (b < vertexCount) angleSum[b] = (angleSum[b] ?? 0) + cornerAngle(b, a, c);
    if (c < vertexCount) angleSum[c] = (angleSum[c] ?? 0) + cornerAngle(c, a, b);
  }
  return angleSum.map((sum) => Math.abs(2 * Math.PI - sum));
}

/** Zebra band index per face from normal·view (surface-continuity readout). */
export function zebraBands(
  positions: number[],
  indices: number[],
  viewDirection: CadVec3,
  bandCount = 8,
): number[] {
  const viewLength = Math.hypot(...viewDirection) || 1;
  const view = viewDirection.map((v) => v / viewLength);
  const bands: number[] = [];
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const normal = faceNormal(positions, indices[i] ?? 0, indices[i + 1] ?? 0, indices[i + 2] ?? 0);
    const facing = Math.abs(
      normal[0] * (view[0] ?? 0) + normal[1] * (view[1] ?? 0) + normal[2] * (view[2] ?? 0),
    );
    bands.push(Math.min(bandCount - 1, Math.floor(facing * bandCount)));
  }
  return bands;
}

/** Curvature comb: samples along a polyline with curvature-scaled teeth. */
export function curvatureComb(
  points: CadVec3[],
  scale = 1,
): Array<{ point: CadVec3; tooth: CadVec3; curvature: number }> {
  return points.map((point, i) => {
    const prev = points[Math.max(0, i - 1)] as CadVec3;
    const next = points[Math.min(points.length - 1, i + 1)] as CadVec3;
    const second: CadVec3 = [
      prev[0] - 2 * point[0] + next[0],
      prev[1] - 2 * point[1] + next[1],
      prev[2] - 2 * point[2] + next[2],
    ];
    const curvature = Math.hypot(...second);
    return {
      point: [...point],
      tooth: [second[0] * scale, second[1] * scale, second[2] * scale],
      curvature,
    };
  });
}

/** Undercut / accessibility vs mould pull direction. */
export function undercutAnalysis(
  positions: number[],
  indices: number[],
  pullDirection: CadVec3,
  minDraftDegrees = 1,
): {
  faceCount: number;
  undercutFaces: number[];
  lowDraftFaces: number[];
  accessiblePercent: number;
} {
  const pullLength = Math.hypot(...pullDirection) || 1;
  const pull = pullDirection.map((v) => v / pullLength);
  const undercutFaces: number[] = [];
  const lowDraftFaces: number[] = [];
  let face = 0;
  for (let i = 0; i + 2 < indices.length; i += 3, face++) {
    const normal = faceNormal(positions, indices[i] ?? 0, indices[i + 1] ?? 0, indices[i + 2] ?? 0);
    const dot = normal[0] * (pull[0] ?? 0) + normal[1] * (pull[1] ?? 0) + normal[2] * (pull[2] ?? 0);
    const dot =
      normal[0] * (pull[0] ?? 0) + normal[1] * (pull[1] ?? 0) + normal[2] * (pull[2] ?? 0);
    const draftDegrees = 90 - (Math.acos(Math.max(-1, Math.min(1, Math.abs(dot)))) * 180) / Math.PI;
    if (dot < -Math.sin((minDraftDegrees * Math.PI) / 180)) undercutFaces.push(face);
    else if (draftDegrees < minDraftDegrees) lowDraftFaces.push(face);
  }
  return {
    faceCount: face,
    undercutFaces,
    lowDraftFaces,
    accessiblePercent: face === 0 ? 100 : ((face - undercutFaces.length) / face) * 100,
  };
}

// --- Browser tree ----------------------------------------------------------

export type CadBrowserNodeKind =
  | 'root'
  | 'component'
  | 'body'
  | 'sketch'
  | 'origin'
  | 'joint'
  | 'feature';
  'root' | 'component' | 'body' | 'sketch' | 'origin' | 'joint' | 'feature';

export interface CadBrowserNode {
  id: string;
  kind: CadBrowserNodeKind;
  label: string;
  suppressed: boolean;
  children: CadBrowserNode[];
}

export function browserTree(design: CadDesign): CadBrowserNode {
  const components = design.components ?? [];
  const componentNode = (id: string): CadBrowserNode => {
    const component = components.find((c) => c.id === id);
    return {
      id,
      kind: 'component',
      label: component?.name ?? id,
      suppressed: Boolean(component?.suppressed),
      children: components.filter((c) => c.parentId === id).map((c) => componentNode(c.id)),
    };
  };
  const sketches = design.features.filter((feature) => feature.kind === 'sketch');
  const solids = design.features.filter((feature) => feature.kind !== 'sketch');
  return {
    id: '__root__',
    kind: 'root',
    label: design.documentMeta?.partNumber || 'Design',
    suppressed: false,
    children: [
      {
        id: '__components__',
        kind: 'component',
        label: 'Components',
        suppressed: false,
        children: components.filter((c) => !c.parentId).map((c) => componentNode(c.id)),
      },
      {
        id: '__bodies__',
        kind: 'body',
        label: 'Bodies',
        suppressed: false,
        children: solids.map((feature) => ({
          id: feature.id,
          kind: 'body' as const,
          label: feature.name,
          suppressed: Boolean('suppressed' in feature && feature.suppressed),
          children: [],
        })),
      },
      {
        id: '__sketches__',
        kind: 'sketch',
        label: 'Sketches',
        suppressed: false,
        children: sketches.map((feature) => ({
          id: feature.id,
          kind: 'sketch' as const,
          label: feature.name,
          suppressed: feature.visible === false,
          children: [],
        })),
      },
      {
        id: '__origins__',
        kind: 'origin',
        label: 'Origins',
        suppressed: false,
        children: ['XY', 'XZ', 'YZ'].map((plane) => ({
          id: `origin:${plane}`,
          kind: 'origin' as const,
          label: `${plane} plane`,
          suppressed: false,
          children: [],
        })),
      },
      {
        id: '__joints__',
        kind: 'joint',
        label: 'Joints',
        suppressed: false,
        children: (design.joints ?? []).map((joint) => ({
          id: joint.id,
          kind: 'joint' as const,
          label: joint.name,
          suppressed: false,
          children: [],
        })),
      },
      {
        id: '__features__',
        kind: 'feature',
        label: 'Features',
        suppressed: false,
        children: design.features.map((feature) => ({
          id: feature.id,
          kind: 'feature' as const,
          label: feature.name,
          suppressed: Boolean('suppressed' in feature && feature.suppressed),
          children: [],
        })),
      },
    ],
  };
}

export type CadBrowserOp =
  | { op: 'rename'; id: string; name: string }
  | { op: 'reorder'; id: string; direction: 'earlier' | 'later' }
  | { op: 'suppress'; id: string; suppressed: boolean }
  | { op: 'isolate'; id: string };

export function applyBrowserOp(
  design: CadDesign,
  op: CadBrowserOp,
): { design: CadDesign; hiddenIds: string[] } {
  const next: CadDesign = {
    ...design,
    features: design.features.map((feature) => ({ ...feature })),
    components: (design.components ?? []).map((component) => ({ ...component })),
    joints: (design.joints ?? []).map((joint) => ({ ...joint })),
  };
  if (op.op === 'rename') {
    const name = op.name.trim().slice(0, 120);
    if (name) {
      for (const list of [next.features, next.components ?? [], next.joints ?? []]) {
        const item = list.find((entry) => entry.id === op.id);
        if (item) item.name = name;
      }
    }
    return { design: next, hiddenIds: [] };
  }
  if (op.op === 'reorder') {
    const move = <T extends { id: string }>(list: T[]): boolean => {
      const index = list.findIndex((entry) => entry.id === op.id);
      const target = op.direction === 'earlier' ? index - 1 : index + 1;
      if (index < 0 || target < 0 || target >= list.length) return false;
      const [item] = list.splice(index, 1);
      if (item) list.splice(target, 0, item);
      return true;
    };
    if (!move(next.features)) move(next.components ?? []);
    return { design: next, hiddenIds: [] };
  }
  if (op.op === 'suppress') {
    const feature = next.features.find((entry) => entry.id === op.id);
    if (feature && feature.kind !== 'sketch') {
      (feature as { suppressed?: boolean }).suppressed = op.suppressed;
    } else if (feature?.kind === 'sketch') {
      feature.visible = !op.suppressed;
    }
    const component = (next.components ?? []).find((entry) => entry.id === op.id);
    if (component) component.suppressed = op.suppressed;
    return { design: next, hiddenIds: [] };
  }
  const allIds = [
    ...next.features.map((feature) => feature.id),
    ...(next.components ?? []).map((component) => component.id),
    ...(next.joints ?? []).map((joint) => joint.id),
  ];
  return { design: next, hiddenIds: allIds.filter((id) => id !== op.id) };
}

// --- Marking menu / shortcut bar / command search --------------------------

const RADIAL_DIRECTIONS = [
  'north',
  'north-east',
  'east',
  'south-east',
  'south',
  'south-west',
  'west',
  'north-west',
] as const;

export function markingMenu(
  design: CadDesign,
  context: string,
): Array<{ direction: (typeof RADIAL_DIRECTIONS)[number]; commandId: string; label: string }> {
  const customisation = design.customisation
    ? normalizeCustomisation(design.customisation)
    : defaultCustomisation();
  const ids =
    customisation.markingMenus[context] ??
    customisation.markingMenus['body'] ??
    customisation.shortcutBar;
  return ids.slice(0, 8).map((commandId, i) => ({
    direction: RADIAL_DIRECTIONS[i] as (typeof RADIAL_DIRECTIONS)[number],
    commandId,
    label: CAD_COMMANDS.find((command) => command.id === commandId)?.label ?? commandId,
  }));
}

export function shortcutBarCommands(
  design: CadDesign,
): Array<{ commandId: string; label: string; workspace: string }> {
  const customisation = design.customisation
    ? normalizeCustomisation(design.customisation)
    : defaultCustomisation();
  return customisation.shortcutBar.map((commandId) => {
    const command = CAD_COMMANDS.find((entry) => entry.id === commandId);
    return { commandId, label: command?.label ?? commandId, workspace: command?.workspace ?? 'design' };
    return {
      commandId,
      label: command?.label ?? commandId,
      workspace: command?.workspace ?? 'design',
    };
  });
}

export function searchCadCommands(
  query: string,
  limit = 20,
): Array<{ commandId: string; label: string; workspace: string; score: number }> {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  const scored = CAD_COMMANDS.map((command) => {
    const label = command.label.toLowerCase();
    const id = command.id.toLowerCase();
    let score = 0;
    if (label === needle || id === needle) score = 100;
    else if (label.startsWith(needle)) score = 80;
    else if (label.includes(needle)) score = 60;
    else if (id.includes(needle)) score = 40;
    else {
      // Subsequence match (omnibar-style).
      let at = 0;
      for (const char of label) if (char === needle[at]) at++;
      if (at === needle.length) score = 20;
    }
    return { commandId: command.id, label: command.label, workspace: command.workspace, score };
  }).filter((entry) => entry.score > 0);
  return scored.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label)).slice(0, limit);
}

// --- SpaceMouse status (honest, not faked) ---------------------------------

export function spaceMouseStatus(webHidAvailable: boolean): {
  supported: boolean;
  status: string;
  axes: string[];
} {
  return {
    supported: false,
    status: webHidAvailable
      ? 'WebHID present; 3Dconnexion driver is a dependency decision for Patrik — no device input is read today.'
      : 'No WebHID in this client; 3Dconnexion support needs the driver dependency decision — orbit/pan/zoom cover navigation today.',
    axes: ['tx', 'ty', 'tz', 'rx', 'ry', 'rz'],
  };
}
