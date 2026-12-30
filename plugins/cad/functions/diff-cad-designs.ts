import type { CadDesign, CadFeature } from '../cad-types';
import { cadStableStringify } from './cad-stable-stringify';
import type { CadDesignDiff, CadFeatureDiffEntry } from './versioning';
import { byId } from './versioning-by-id';

function featureName(feature: CadFeature): string {
  const named = feature as { name?: unknown };
  return typeof named.name === 'string' && named.name ? named.name : feature.kind;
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
