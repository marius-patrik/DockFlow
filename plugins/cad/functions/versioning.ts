import type {
  CadDesign,
  CadFeature,
  CadParameter,
  CadVersionInfo,
  CadVersioning,
} from './cad-types';

/**
 * Versioning & branching engine (Fusion parity §1): version snapshot
 * row naming, content hashing, feature/parameter diff, feature-level
 * three-way merge, external-reference pin status and where-used.
 * Pure — the server (`cad-versioning.ts`) owns persistence; snapshots
 * are hidden `cad_designs` rows named `__version__:<id>:<n>`.
 */

export const CAD_VERSION_PREFIX = '__version__:';

export function cadVersionRowName(designId: number, version: number): string {
  return `${CAD_VERSION_PREFIX}${designId}:${version}`;
}

export function parseCadVersionRowName(name: string): { designId: number; version: number } | null {
  if (!name.startsWith(CAD_VERSION_PREFIX)) return null;
  const parts = name.slice(CAD_VERSION_PREFIX.length).split(':');
  if (parts.length !== 2) return null;
  const designId = Number(parts[0]);
  const version = Number(parts[1]);
  if (!Number.isInteger(designId) || designId <= 0) return null;
  if (!Number.isInteger(version) || version <= 0) return null;
  return { designId, version };
}

export const isCadVersionRowName = (name: string): boolean => parseCadVersionRowName(name) !== null;

export const SOURCES = ['save', 'manual', 'restore', 'branch', 'merge'] as const;

export function normalizeCadVersionInfo(raw: unknown): CadVersionInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Partial<CadVersionInfo>;
  if (!Number.isInteger(value.designId) || (value.designId ?? 0) <= 0) return null;
  if (!Number.isInteger(value.version) || (value.version ?? 0) <= 0) return null;
  return {
    designId: value.designId as number,
    version: value.version as number,
    branch: typeof value.branch === 'string' && value.branch ? value.branch.slice(0, 80) : 'main',
    authorId: typeof value.authorId === 'string' ? value.authorId.slice(0, 120) : '',
    authorName: typeof value.authorName === 'string' ? value.authorName.slice(0, 120) : '',
    comment: typeof value.comment === 'string' ? value.comment.slice(0, 500) : '',
    milestone: value.milestone === true,
    source: SOURCES.includes(value.source as (typeof SOURCES)[number])
      ? (value.source as CadVersionInfo['source'])
      : 'save',
    createdAt: typeof value.createdAt === 'string' ? value.createdAt.slice(0, 64) : '',
    contentHash: typeof value.contentHash === 'string' ? value.contentHash.slice(0, 64) : '',
  };
}

export function normalizeCadVersioning(raw: unknown): CadVersioning {
  const fallback: CadVersioning = { branchName: 'main', referencePins: {} };
  if (!raw || typeof raw !== 'object') return fallback;
  const value = raw as Partial<CadVersioning>;
  const pins: CadVersioning['referencePins'] = {};
  if (value.referencePins && typeof value.referencePins === 'object') {
    for (const [definitionId, pin] of Object.entries(value.referencePins).slice(0, 200)) {
      if (
        pin &&
        Number.isInteger(pin.designId) &&
        pin.designId > 0 &&
        Number.isInteger(pin.version) &&
        pin.version > 0
      ) {
        pins[definitionId.slice(0, 120)] = { designId: pin.designId, version: pin.version };
      }
    }
  }
  const from = value.branchedFrom;
  return {
    branchName:
      typeof value.branchName === 'string' && value.branchName.trim()
        ? value.branchName.trim().slice(0, 80)
        : 'main',
    ...(from &&
    Number.isInteger(from.designId) &&
    from.designId > 0 &&
    Number.isInteger(from.version) &&
    from.version > 0
      ? {
          branchedFrom: {
            designId: from.designId,
            version: from.version,
            branch:
              typeof from.branch === 'string' && from.branch ? from.branch.slice(0, 80) : 'main',
          },
        }
      : {}),
    referencePins: pins,
  };
}

/** Deterministic JSON: object keys sorted, undefined dropped. */
export function cadStableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(cadStableStringify).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, entry]) => entry !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries
    .map(([key, entry]) => `${JSON.stringify(key)}:${cadStableStringify(entry)}`)
    .join(',')}}`;
}

/** Content hash of a design, ignoring snapshot metadata so a version
 * snapshot hashes exactly like the design it was taken from. */
export function cadDesignContentHash(design: CadDesign): string {
  const { versionInfo: _ignored, ...content } = design;
  const text = cadStableStringify(content);
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export interface CadFeatureDiffEntry {
  id: string;
  kind: string;
  name: string;
}

export interface CadDesignDiff {
  featuresAdded: CadFeatureDiffEntry[];
  featuresRemoved: CadFeatureDiffEntry[];
  featuresChanged: CadFeatureDiffEntry[];
  /** Geometry-diff highlight set: added + changed feature ids. */
  highlightedFeatureIds: string[];
  parametersAdded: Array<{ name: string; value: number }>;
  parametersRemoved: Array<{ name: string; value: number }>;
  parametersChanged: Array<{ name: string; from: number; to: number }>;
  componentsAdded: string[];
  componentsRemoved: string[];
  componentsChanged: string[];
  metaChanged: string[];
  featureKindDelta: Record<string, number>;
  identical: boolean;
}

function featureName(feature: CadFeature): string {
  const named = feature as { name?: unknown };
  return typeof named.name === 'string' && named.name ? named.name : feature.kind;
}

function byId<T extends { id: string }>(items: T[] | undefined): Map<string, T> {
  return new Map((items ?? []).map((item) => [item.id, item]));
}

export function diffCadDesigns(before: CadDesign, after: CadDesign): CadDesignDiff {
  const beforeFeatures = byId(before.features);
  const afterFeatures = byId(after.features);
  const featuresAdded: CadFeatureDiffEntry[] = [];
  const featuresRemoved: CadFeatureDiffEntry[] = [];
  const featuresChanged: CadFeatureDiffEntry[] = [];
  for (const feature of after.features) {
    const prior = beforeFeatures.get(feature.id);
    if (!prior)
      featuresAdded.push({ id: feature.id, kind: feature.kind, name: featureName(feature) });
    else if (cadStableStringify(prior) !== cadStableStringify(feature)) {
      featuresChanged.push({ id: feature.id, kind: feature.kind, name: featureName(feature) });
    }
  }
  for (const feature of before.features) {
    if (!afterFeatures.has(feature.id)) {
      featuresRemoved.push({ id: feature.id, kind: feature.kind, name: featureName(feature) });
    }
  }
  const beforeParams = new Map((before.parameters ?? []).map((p) => [p.name, p]));
  const afterParams = new Map((after.parameters ?? []).map((p) => [p.name, p]));
  const parametersAdded: CadDesignDiff['parametersAdded'] = [];
  const parametersRemoved: CadDesignDiff['parametersRemoved'] = [];
  const parametersChanged: CadDesignDiff['parametersChanged'] = [];
  for (const param of after.parameters ?? []) {
    const prior = beforeParams.get(param.name);
    if (!prior) parametersAdded.push({ name: param.name, value: param.value });
    else if (cadStableStringify(prior) !== cadStableStringify(param)) {
      parametersChanged.push({ name: param.name, from: prior.value, to: param.value });
    }
  }
  for (const param of before.parameters ?? []) {
    if (!afterParams.has(param.name))
      parametersRemoved.push({ name: param.name, value: param.value });
  }
  const componentDiff = <T extends { id: string; name: string }>(
    prior: T[] | undefined,
    next: T[] | undefined,
  ) => {
    const priorById = byId(prior);
    const nextById = byId(next);
    return {
      added: (next ?? []).filter((c) => !priorById.has(c.id)).map((c) => c.name),
      removed: (prior ?? []).filter((c) => !nextById.has(c.id)).map((c) => c.name),
      changed: (next ?? [])
        .filter((c) => {
          const old = priorById.get(c.id);
          return old !== undefined && cadStableStringify(old) !== cadStableStringify(c);
        })
        .map((c) => c.name),
    };
  };
  const definitions = componentDiff(before.componentDefinitions, after.componentDefinitions);
  const instances = componentDiff(before.components, after.components);
  const metaBefore = (before.documentMeta ?? {}) as Record<string, unknown>;
  const metaAfter = (after.documentMeta ?? {}) as Record<string, unknown>;
  const metaChanged = [...new Set([...Object.keys(metaBefore), ...Object.keys(metaAfter)])].filter(
    (key) => cadStableStringify(metaBefore[key]) !== cadStableStringify(metaAfter[key]),
  );
  const featureKindDelta: Record<string, number> = {};
  for (const feature of before.features) {
    featureKindDelta[feature.kind] = (featureKindDelta[feature.kind] ?? 0) - 1;
  }
  for (const feature of after.features) {
    featureKindDelta[feature.kind] = (featureKindDelta[feature.kind] ?? 0) + 1;
  }
  for (const kind of Object.keys(featureKindDelta)) {
    if (featureKindDelta[kind] === 0) delete featureKindDelta[kind];
  }
  const identical =
    featuresAdded.length === 0 &&
    featuresRemoved.length === 0 &&
    featuresChanged.length === 0 &&
    parametersAdded.length === 0 &&
    parametersRemoved.length === 0 &&
    parametersChanged.length === 0 &&
    definitions.added.length + definitions.removed.length + definitions.changed.length === 0 &&
    instances.added.length + instances.removed.length + instances.changed.length === 0 &&
    metaChanged.length === 0;
  return {
    featuresAdded,
    featuresRemoved,
    featuresChanged,
    highlightedFeatureIds: [...featuresAdded, ...featuresChanged].map((entry) => entry.id),
    parametersAdded,
    parametersRemoved,
    parametersChanged,
    componentsAdded: [...definitions.added, ...instances.added],
    componentsRemoved: [...definitions.removed, ...instances.removed],
    componentsChanged: [...definitions.changed, ...instances.changed],
    metaChanged,
    featureKindDelta,
    identical,
  };
}

export interface CadMergeConflict {
  kind: 'feature' | 'parameter' | 'key';
  id: string;
  detail: string;
  resolution: 'ours' | 'theirs' | 'unresolved';
}

export interface CadMergeResult {
  design: CadDesign;
  conflicts: CadMergeConflict[];
  applied: string[];
}

export type Resolution = 'ours' | 'theirs';

function mergeKeyed<T>(
  base: Map<string, T>,
  ours: Map<string, T>,
  theirs: Map<string, T>,
  kind: CadMergeConflict['kind'],
  resolutions: Record<string, Resolution>,
  conflicts: CadMergeConflict[],
  applied: string[],
): Map<string, T> {
  const merged = new Map<string, T>();
  const ids = new Set([...base.keys(), ...ours.keys(), ...theirs.keys()]);
  const same = (a: T | undefined, b: T | undefined) =>
    cadStableStringify(a) === cadStableStringify(b);
  for (const id of ids) {
    const baseValue = base.get(id);
    const ourValue = ours.get(id);
    const theirValue = theirs.get(id);
    if (same(ourValue, theirValue)) {
      if (ourValue !== undefined) merged.set(id, ourValue);
    } else if (same(baseValue, ourValue)) {
      // Only theirs changed (edit, add or delete).
      if (theirValue !== undefined) merged.set(id, theirValue);
      applied.push(`${kind} ${id}: took theirs`);
    } else if (same(baseValue, theirValue)) {
      if (ourValue !== undefined) merged.set(id, ourValue);
    } else {
      const resolution = resolutions[id];
      const detail =
        baseValue === undefined
          ? 'added on both sides with different content'
          : ourValue === undefined
            ? 'deleted here, changed on the branch'
            : theirValue === undefined
              ? 'changed here, deleted on the branch'
              : 'changed on both sides';
      conflicts.push({ kind, id, detail, resolution: resolution ?? 'unresolved' });
      const winner = resolution === 'theirs' ? theirValue : ourValue;
      if (winner !== undefined) merged.set(id, winner);
      if (resolution) applied.push(`${kind} ${id}: conflict resolved as ${resolution}`);
    }
  }
  return merged;
}

/** Feature-level three-way merge. `ours` is the target design,
 * `theirs` the branch being merged in, `base` the fork-point design. */
export function mergeCadDesigns(
  base: CadDesign,
  ours: CadDesign,
  theirs: CadDesign,
  resolutions: Record<string, Resolution> = {},
): CadMergeResult {
  const conflicts: CadMergeConflict[] = [];
  const applied: string[] = [];
  const mergedFeatures = mergeKeyed(
    byId(base.features),
    byId(ours.features),
    byId(theirs.features),
    'feature',
    resolutions,
    conflicts,
    applied,
  );
  // Order: ours first, then branch-only features after their nearest
  // surviving predecessor in branch order.
  const features: CadFeature[] = [];
  const placed = new Set<string>();
  for (const feature of ours.features) {
    const merged = mergedFeatures.get(feature.id);
    if (merged && !placed.has(feature.id)) {
      features.push(merged);
      placed.add(feature.id);
    }
  }
  let insertAt = features.length;
  for (const feature of theirs.features) {
    if (placed.has(feature.id)) {
      insertAt = features.findIndex((entry) => entry.id === feature.id) + 1;
      continue;
    }
    const merged = mergedFeatures.get(feature.id);
    if (merged) {
      features.splice(insertAt, 0, merged);
      placed.add(feature.id);
      insertAt += 1;
    }
  }
  const byName = (params: CadParameter[] | undefined) =>
    new Map((params ?? []).map((param) => [param.name, param]));
  const mergedParams = mergeKeyed(
    byName(base.parameters),
    byName(ours.parameters),
    byName(theirs.parameters),
    'parameter',
    resolutions,
    conflicts,
    applied,
  );
  const parameters = [
    ...(ours.parameters ?? []).filter((param) => mergedParams.has(param.name)),
    ...(theirs.parameters ?? []).filter(
      (param) =>
        mergedParams.has(param.name) && !(ours.parameters ?? []).some((p) => p.name === param.name),
    ),
  ].map((param) => mergedParams.get(param.name) as CadParameter);

  const design: CadDesign = { ...ours, features, parameters };
  const handled = new Set(['features', 'parameters', 'versionInfo']);
  const keys = new Set([...Object.keys(base), ...Object.keys(ours), ...Object.keys(theirs)]) as Set<
    keyof CadDesign
  >;
  for (const key of keys) {
    if (handled.has(key)) continue;
    const baseValue = base[key];
    const ourValue = ours[key];
    const theirValue = theirs[key];
    if (cadStableStringify(ourValue) === cadStableStringify(theirValue)) continue;
    if (cadStableStringify(baseValue) === cadStableStringify(ourValue)) {
      (design as unknown as Record<string, unknown>)[key] = theirValue;
      applied.push(`key ${key}: took theirs`);
    } else if (cadStableStringify(baseValue) !== cadStableStringify(theirValue)) {
      const resolution = resolutions[key];
      conflicts.push({
        kind: 'key',
        id: key,
        detail: 'changed on both sides',
        resolution: resolution ?? 'unresolved',
      });
      if (resolution === 'theirs') {
        (design as unknown as Record<string, unknown>)[key] = theirValue;
        applied.push(`key ${key}: conflict resolved as theirs`);
      }
    }
  }
  delete design.versionInfo;
  return { design, conflicts, applied };
}

export interface CadReferenceStatus {
  definitionId: string;
  definitionName: string;
  designId: number;
  pinnedVersion: number | null;
  latestVersion: number | null;
  outOfDate: boolean;
}

export function cadReferenceStatus(
  design: CadDesign,
  latestByDesignId: ReadonlyMap<number, number>,
): CadReferenceStatus[] {
  const pins = normalizeCadVersioning(design.versioning).referencePins;
  return (design.componentDefinitions ?? [])
    .filter((definition) => definition.externalDesignId !== undefined)
    .map((definition) => {
      const designId = definition.externalDesignId as number;
      const pinnedVersion = pins[definition.id]?.version ?? null;
      const latestVersion = latestByDesignId.get(designId) ?? null;
      return {
        definitionId: definition.id,
        definitionName: definition.name,
        designId,
        pinnedVersion,
        latestVersion,
        outOfDate:
          pinnedVersion !== null && latestVersion !== null && latestVersion > pinnedVersion,
      };
    });
}

export interface CadWhereUsedEntry {
  id: number;
  name: string;
  design: CadDesign;
}

export function cadWhereUsed(
  designId: number,
  entries: CadWhereUsedEntry[],
): Array<{ id: number; name: string; via: 'assembly-reference' | 'branch' }> {
  const used: Array<{ id: number; name: string; via: 'assembly-reference' | 'branch' }> = [];
  for (const entry of entries) {
    if (entry.id === designId) continue;
    if (
      (entry.design.componentDefinitions ?? []).some(
        (definition) => definition.externalDesignId === designId,
      )
    ) {
      used.push({ id: entry.id, name: entry.name, via: 'assembly-reference' });
    } else if (
      normalizeCadVersioning(entry.design.versioning).branchedFrom?.designId === designId
    ) {
      used.push({ id: entry.id, name: entry.name, via: 'branch' });
    }
  }
  return used;
}

export function cadBranchNameError(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'Branch name is required';
  if (trimmed.length > 80) return 'Branch name is too long (80 characters max)';
  if (/[\s~^:?*[\\]/.test(trimmed) || trimmed.includes('..') || trimmed.endsWith('.lock')) {
    return 'Branch name contains characters that are not allowed';
  }
  if (trimmed === 'main') return 'Branch name "main" is the default branch';
  return null;
}
