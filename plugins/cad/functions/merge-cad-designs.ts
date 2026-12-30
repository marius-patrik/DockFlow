import type { CadDesign, CadFeature, CadParameter } from '../cad-types';
import { cadStableStringify } from './cad-stable-stringify';
import type { CadMergeConflict, CadMergeResult, Resolution } from './versioning';
import { byId } from './versioning-by-id';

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
