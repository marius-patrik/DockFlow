import type {
  CadBaseFeature,
  CadCapturedPosition,
  CadDesign,
  CadFeature,
} from '../cad-types';
import { deleteFeatureWithHealing } from './history';

/**
 * History depth engine (parity §9, slice 34; contract
 * docs/plans/cad-history-depth.md): dependency graph, checked
 * reorder, delete preview, edit-feature fields, lost-reference
 * repair, per-component timeline, capture position, history
 * capture toggle / direct-to-parametric conversion, configured
 * instance insert, linked-parameter sheet sync. Pure functions —
 * server applies them, panel echoes them, agents use `cad.history.*`.
 */

export function historyCatalogue() {
  return {
    operations: [
      'dependencies',
      'reorder',
      'deletePreview',
      'editFields',
      'applyEdit',
      'lostReferences',
      'repair',
      'timeline',
      'capturePosition',
      'convert',
      'insertConfigured',
      'syncLinked',
    ],
    captureModes: ['parametric', 'direct'],
  };
}

function collectReferencedIds(value: unknown, known: Set<string>, into: Set<string>): void {
  if (typeof value === 'string') {
    if (known.has(value)) into.add(value);
  } else if (Array.isArray(value)) {
    for (const entry of value) collectReferencedIds(entry, known, into);
  } else if (value && typeof value === 'object') {
    for (const entry of Object.values(value)) collectReferencedIds(entry, known, into);
  }
}

/** Feature id → ids of features its stored inputs reference. */
export function featureDependencies(design: CadDesign): Record<string, string[]> {
  const known = new Set(design.features.map((feature) => feature.id));
  const result: Record<string, string[]> = {};
  for (const feature of design.features) {
    const found = new Set<string>();
    for (const [field, value] of Object.entries(feature)) {
      if (field === 'id' || field === 'name') continue;
      collectReferencedIds(value, known, found);
    }
    found.delete(feature.id);
    result[feature.id] = [...found];
  }
  return result;
}

/**
 * Move a feature to a new timeline index, dependency-checked: every
 * dependency must stay before it and every dependent after it.
 * Blocked moves throw naming each blocker.
 */
export function reorderFeature(
  design: CadDesign,
  featureId: string,
  toIndex: number,
): { document: CadDesign; warnings: string[] } {
  const from = design.features.findIndex((feature) => feature.id === featureId);
  if (from < 0) throw new Error(`unknown CAD feature ${featureId}`);
  const target = Math.max(0, Math.min(toIndex, design.features.length - 1));
  const features = [...design.features];
  const [moved] = features.splice(from, 1);
  features.splice(target, 0, moved);
  const position = new Map(features.map((feature, index) => [feature.id, index]));
  const dependencies = featureDependencies(design);
  const blockers: string[] = [];
  for (const dependencyId of dependencies[featureId] ?? []) {
    if ((position.get(dependencyId) ?? 0) > target) {
      const name = design.features.find((f) => f.id === dependencyId)?.name;
      blockers.push(`${moved.name} depends on ${name ?? dependencyId}, which would come after it`);
    }
  }
  for (const feature of design.features) {
    if (feature.id === featureId) continue;
    if (
      (dependencies[feature.id] ?? []).includes(featureId) &&
      (position.get(feature.id) ?? 0) < target
    ) {
      blockers.push(`${feature.name} depends on ${moved.name}, which would come after it`);
    }
  }
  if (blockers.length > 0) throw new Error(blockers.join('; '));
  return {
    document: {
      ...design,
      features,
      timelineMarker:
        design.timelineMarker === undefined
          ? undefined
          : Math.max(0, Math.min(design.timelineMarker, features.length)),
    },
    warnings: [],
  };
}

/** Dry-run delete: exactly what the pre-delete prompt must show. */
export function deletePreview(
  design: CadDesign,
  featureId: string,
): { healed: string[]; dependents: string[] } {
  const { healed } = deleteFeatureWithHealing(design, featureId);
  const dependencies = featureDependencies(design);
  const dependents = design.features
    .filter((feature) => (dependencies[feature.id] ?? []).includes(featureId))
    .map((feature) => feature.name);
  return { healed, dependents };
}

export interface CadFeatureEditField {
  field: string;
  type: 'number' | 'string' | 'boolean' | 'tuple';
  value: number | string | boolean | number[];
}

/** Stored scalar/tuple inputs of a feature, for the edit dialog. */
export function featureEditFields(feature: CadFeature): CadFeatureEditField[] {
  const fields: CadFeatureEditField[] = [];
  for (const [field, value] of Object.entries(feature)) {
    if (field === 'id' || field === 'kind') continue;
    if (typeof value === 'number' && Number.isFinite(value)) {
      fields.push({ field, type: 'number', value });
    } else if (typeof value === 'string') {
      fields.push({ field, type: 'string', value });
    } else if (typeof value === 'boolean') {
      fields.push({ field, type: 'boolean', value });
    } else if (
      Array.isArray(value) &&
      value.length >= 2 &&
      value.length <= 4 &&
      value.every((entry) => typeof entry === 'number' && Number.isFinite(entry))
    ) {
      fields.push({ field, type: 'tuple', value: [...(value as number[])] });
    }
  }
  return fields;
}

/** Apply edit-dialog values; unknown fields / bad numbers throw. */
export function applyFeatureEdit(
  design: CadDesign,
  featureId: string,
  values: Record<string, number | string | boolean | number[]>,
): { document: CadDesign; changed: string[] } {
  const feature = design.features.find((entry) => entry.id === featureId);
  if (!feature) throw new Error(`unknown CAD feature ${featureId}`);
  const editable = new Map(featureEditFields(feature).map((entry) => [entry.field, entry]));
  const changed: string[] = [];
  const next = { ...feature } as unknown as Record<string, unknown>;
  for (const [field, value] of Object.entries(values)) {
    const spec = editable.get(field);
    if (!spec) throw new Error(`${feature.name}: ${field} is not an editable input`);
    if (spec.type === 'number' && (typeof value !== 'number' || !Number.isFinite(value))) {
      throw new Error(`${feature.name}.${field} must be a finite number`);
    }
    if (
      spec.type === 'tuple' &&
      (!Array.isArray(value) ||
        value.length !== (spec.value as number[]).length ||
        value.some((entry) => typeof entry !== 'number' || !Number.isFinite(entry)))
    ) {
      throw new Error(`${feature.name}.${field} must be ${(spec.value as number[]).length} numbers`);
    }
    if (JSON.stringify(next[field]) !== JSON.stringify(value)) changed.push(field);
    next[field] = value;
  }
  return {
    changed,
    document: {
      ...design,
      features: design.features.map((entry) =>
        entry.id === featureId ? (next as unknown as CadFeature) : entry,
      ),
    },
  };
}

export interface CadLostReference {
  featureId: string;
  featureName: string;
  field: string;
  missingId: string;
}

const REFERENCE_FIELDS = ['sketchId', 'planeId', 'profileSketchId', 'pathSketchId'] as const;

/** Dangling sketch/plane/section/host references (topo naming). */
export function lostReferences(design: CadDesign): CadLostReference[] {
  const known = new Set(design.features.map((feature) => feature.id));
  const lost: CadLostReference[] = [];
  const check = (feature: CadFeature, field: string, id: unknown) => {
    if (typeof id === 'string' && id && !known.has(id)) {
      lost.push({ featureId: feature.id, featureName: feature.name, field, missingId: id });
    }
  };
  for (const feature of design.features) {
    const record = feature as unknown as Record<string, unknown>;
    for (const field of REFERENCE_FIELDS) check(feature, field, record[field]);
    const host = record.host as { planeId?: unknown } | undefined;
    if (host) check(feature, 'host.planeId', host.planeId);
    const sections = record.sections as Array<{ sketchId?: unknown }> | undefined;
    sections?.forEach((section, index) =>
      check(feature, `sections.${index}.sketchId`, section.sketchId),
    );
  }
  return lost;
}

/** Re-pick a lost reference to an existing feature. */
export function repairReference(
  design: CadDesign,
  featureId: string,
  field: string,
  newId: string,
): { document: CadDesign; repaired: string } {
  if (!design.features.some((feature) => feature.id === newId)) {
    throw new Error(`repair target ${newId} is not an existing feature`);
  }
  const feature = design.features.find((entry) => entry.id === featureId);
  if (!feature) throw new Error(`unknown CAD feature ${featureId}`);
  const next = structuredClone(feature) as unknown as Record<string, unknown>;
  const parts = field.split('.');
  let cursor: Record<string, unknown> = next;
  for (const part of parts.slice(0, -1)) {
    const child = Array.isArray(cursor)
      ? (cursor as unknown as unknown[])[Number(part)]
      : cursor[part];
    if (!child || typeof child !== 'object') {
      throw new Error(`${feature.name}: no reference field ${field}`);
    }
    cursor = child as Record<string, unknown>;
  }
  const leaf = parts[parts.length - 1];
  if (typeof cursor[leaf] !== 'string') {
    throw new Error(`${feature.name}: no reference field ${field}`);
  }
  const missingId = cursor[leaf] as string;
  cursor[leaf] = newId;
  return {
    repaired: `${feature.name}.${field}: ${missingId} → ${newId}`,
    document: {
      ...design,
      features: design.features.map((entry) =>
        entry.id === featureId ? (next as unknown as CadFeature) : entry,
      ),
    },
  };
}

export interface CadTimelineEntry {
  kind: 'base' | 'feature' | 'capture';
  id: string;
  name: string;
  index: number;
  featureKind?: string | undefined;
  suppressed?: boolean | undefined;
}

/**
 * Timeline for the root component or one component instance:
 * sketch ownership plus definition derive lists scope the features;
 * base feature heads the list, captures interleave at their index.
 */
export function timelineEntries(design: CadDesign, componentId?: string): CadTimelineEntry[] {
  const instance = componentId
    ? (design.components ?? []).find((entry) => entry.id === componentId)
    : undefined;
  if (componentId && !instance) throw new Error(`unknown CAD component ${componentId}`);
  const definition = instance
    ? (design.componentDefinitions ?? []).find((entry) => entry.id === instance.definitionId)
    : undefined;
  const derived = new Set(definition?.deriveFeatureIds ?? []);
  const entries: CadTimelineEntry[] = [];
  if (design.baseFeature && !componentId) {
    entries.push({
      kind: 'base',
      id: design.baseFeature.id,
      name: design.baseFeature.name,
      index: -1,
    });
  }
  design.features.forEach((feature, index) => {
    const owned =
      feature.kind === 'sketch' ? feature.componentId : undefined;
    const inScope = componentId
      ? owned === componentId || derived.has(feature.id)
      : owned === undefined;
    if (inScope) {
      entries.push({
        kind: 'feature',
        id: feature.id,
        name: feature.name,
        index,
        featureKind: feature.kind,
        suppressed: feature.kind !== 'sketch' ? feature.suppressed : undefined,
      });
    }
  });
  for (const capture of design.capturedPositions ?? []) {
    if (componentId && capture.instanceId !== componentId) continue;
    entries.push({ kind: 'capture', id: capture.id, name: capture.name, index: capture.atIndex });
  }
  return entries.sort((a, b) => a.index - b.index || (a.kind === 'capture' ? 1 : -1));
}

/** Snapshot a component instance transform into the timeline. */
export function capturePosition(
  design: CadDesign,
  instanceId: string,
  id: string,
  name: string,
): { document: CadDesign; capture: CadCapturedPosition } {
  const instance = (design.components ?? []).find((entry) => entry.id === instanceId);
  if (!instance) throw new Error(`unknown CAD component ${instanceId}`);
  const capture: CadCapturedPosition = {
    id,
    name,
    instanceId,
    transform: structuredClone(instance.transform),
    atIndex: design.timelineMarker ?? design.features.length,
  };
  return {
    capture,
    document: {
      ...design,
      capturedPositions: [...(design.capturedPositions ?? []), capture],
    },
  };
}

/** Design-history toggle: capture (parametric) or direct modelling. */
export function setHistoryCapture(
  design: CadDesign,
  capture: boolean,
): { document: CadDesign; mode: 'parametric' | 'direct' } {
  return {
    mode: capture ? 'parametric' : 'direct',
    document: { ...design, historyCapture: capture },
  };
}

/**
 * Convert a direct design to parametric: history starts from the
 * current state — capture on, marker to end, current geometry
 * recorded as the base feature when none exists.
 */
export function convertDirectToParametric(design: CadDesign): {
  document: CadDesign;
  baseFeature: CadBaseFeature;
} {
  const baseFeature: CadBaseFeature = design.baseFeature ?? {
    id: 'base-feature',
    name: 'Base feature',
    source: 'direct modelling conversion',
    format: 'internal',
  };
  return {
    baseFeature,
    document: {
      ...design,
      historyCapture: true,
      baseFeature,
      timelineMarker: design.features.length,
    },
  };
}

/** Insert a component instance carrying a chosen configuration. */
export function insertConfiguredInstance(
  design: CadDesign,
  configurationId: string,
  id: string,
  name: string,
): { document: CadDesign; instanceId: string } {
  const configuration = (design.configurations ?? []).find(
    (entry) => entry.id === configurationId,
  );
  if (!configuration) throw new Error(`unknown CAD configuration ${configurationId}`);
  const definitionId =
    Object.values(configuration.componentChoices ?? {})[0] ??
    (design.componentDefinitions ?? [])[0]?.id;
  if (!definitionId) throw new Error('no component definition to insert');
  return {
    instanceId: id,
    document: {
      ...design,
      components: [
        ...(design.components ?? []),
        {
          id,
          name,
          definitionId,
          configurationId,
          transform: { translation: [0, 0, 0], rotation: [0, 0, 0] },
        },
      ],
    },
  };
}

/**
 * Sync linked parameters from spreadsheet values keyed
 * `source!cell` (server sheet read). Missing cells are reported,
 * never silently zeroed; expression parameters stay expression-led.
 */
export function syncLinkedParameters(
  design: CadDesign,
  values: Record<string, number>,
): { document: CadDesign; updated: string[]; missing: string[] } {
  const updated: string[] = [];
  const missing: string[] = [];
  const parameters = (design.parameters ?? []).map((parameter) => {
    if (!parameter.link) return parameter;
    const key = `${parameter.link.source}!${parameter.link.cell}`;
    const value = values[key];
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      missing.push(`${parameter.name} (${key})`);
      return parameter;
    }
    updated.push(parameter.name);
    return { ...parameter, value, expression: undefined };
  });
  return { document: { ...design, parameters }, updated, missing };
}
