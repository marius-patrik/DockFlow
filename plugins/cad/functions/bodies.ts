/**
 * Bodies & components in modelling (Fusion parity §4): many solid
 * bodies per component with per-body name/material, body↔component
 * conversion, active-component feature ownership, grounding, rigid
 * groups, independent component origins and per-body properties.
 * Pure and shared by panel + server (`cad.bodies.*` MCP mirrors it).
 * Contract: .agents/requirements/cad-bodies.md.
 */

import { applyMatrix, type CadMatrix, multiplyMatrix, transformMatrix } from './assembly';
import type {
  CadBody,
  CadBodyResult,
  CadDesign,
  CadFeature,
  CadKernelBody,
  CadRecomputeResult,
  CadRigidGroup,
  CadTransform,
} from './cad-types';
import { componentMaterial, findMaterial, massGrams } from './materials';

export const ROOT_COMPONENT_ID = 'root';

export const isRootComponent = (componentId: string | undefined) =>
  componentId === undefined || componentId === ROOT_COMPONENT_ID;

const cleanName = (name: string, fallback: string) => name.trim().slice(0, 200) || fallback;

/** Validated body records: ids/names present, duplicates dropped. */
export function normalizeBodies(design: CadDesign): CadBody[] {
  const seen = new Set<string>();
  const out: CadBody[] = [];
  for (const [index, body] of (design.bodies ?? []).entries()) {
    if (!body?.id || seen.has(body.id)) continue;
    seen.add(body.id);
    out.push({
      ...body,
      name: cleanName(body.name ?? '', `Body${index + 1}`),
      visible: body.visible ?? true,
      featureIds: body.featureIds ? [...new Set(body.featureIds)] : undefined,
    });
  }
  return out;
}

export function normalizeRigidGroups(design: CadDesign): CadRigidGroup[] {
  const seen = new Set<string>();
  const out: CadRigidGroup[] = [];
  for (const group of design.rigidGroups ?? []) {
    if (!group?.id || seen.has(group.id)) continue;
    seen.add(group.id);
    out.push({
      id: group.id,
      name: cleanName(group.name ?? '', 'Rigid group'),
      instanceIds: [...new Set(group.instanceIds ?? [])],
    });
  }
  return out;
}

/** Bodies owned by one component (absent/'root' = root component). */
export function bodiesForComponent(design: CadDesign, componentId?: string): CadBody[] {
  return normalizeBodies(design).filter((body) =>
    isRootComponent(componentId)
      ? isRootComponent(body.componentId)
      : body.componentId === componentId,
  );
}

export function activeComponentId(design: CadDesign): string {
  const active = design.activeComponentId;
  if (isRootComponent(active)) return ROOT_COMPONENT_ID;
  return (design.components ?? []).some((entry) => entry.id === active)
    ? (active as string)
    : ROOT_COMPONENT_ID;
}

function requireComponent(design: CadDesign, componentId: string) {
  const instance = (design.components ?? []).find((entry) => entry.id === componentId);
  if (!instance) throw new Error(`unknown CAD component ${componentId}`);
  return instance;
}

function requireBody(design: CadDesign, bodyId: string): CadBody {
  const body = normalizeBodies(design).find((entry) => entry.id === bodyId);
  if (!body) throw new Error(`unknown CAD body ${bodyId}`);
  return body;
}

const withBodies = (design: CadDesign, bodies: CadBody[]): CadDesign => ({ ...design, bodies });

export function addBody(design: CadDesign, body: CadBody): { document: CadDesign; body: CadBody } {
  const bodies = normalizeBodies(design);
  if (bodies.some((entry) => entry.id === body.id))
    throw new Error(`duplicate CAD body ${body.id}`);
  if (!isRootComponent(body.componentId)) requireComponent(design, body.componentId as string);
  const next: CadBody = {
    ...body,
    name: cleanName(body.name, `Body${bodies.length + 1}`),
    visible: body.visible ?? true,
  };
  return { document: withBodies(design, [...bodies, next]), body: next };
}

export function renameBody(design: CadDesign, bodyId: string, name: string): CadDesign {
  requireBody(design, bodyId);
  return withBodies(
    design,
    normalizeBodies(design).map((body) =>
      body.id === bodyId ? { ...body, name: cleanName(name, body.name) } : body,
    ),
  );
}

/** Per-body material (§10); null clears back to component/body default. */
export function assignBodyMaterial(
  design: CadDesign,
  bodyId: string,
  materialId: string | null,
): CadDesign {
  requireBody(design, bodyId);
  if (materialId !== null && !findMaterial(design, materialId))
    throw new Error(`unknown CAD material ${materialId}`);
  return withBodies(
    design,
    normalizeBodies(design).map((body) =>
      body.id === bodyId ? { ...body, materialId: materialId ?? undefined } : body,
    ),
  );
}

export function setBodyVisible(design: CadDesign, bodyId: string, visible: boolean): CadDesign {
  requireBody(design, bodyId);
  return withBodies(
    design,
    normalizeBodies(design).map((body) => (body.id === bodyId ? { ...body, visible } : body)),
  );
}

export function removeBody(design: CadDesign, bodyId: string): CadDesign {
  requireBody(design, bodyId);
  return withBodies(
    design,
    normalizeBodies(design).filter((body) => body.id !== bodyId),
  );
}

/**
 * Reconcile body metadata with the kernel split of one component:
 * metadata order maps to kernel solids in compound order; extra
 * kernel solids synthesise BodyN records, extra metadata rows keep
 * their identity with no geometry. Material resolution is per body,
 * then component override, then design body material.
 */
export function reconcileBodies(
  design: CadDesign,
  kernelBodies: CadKernelBody[],
  componentId?: string,
): CadBodyResult[] {
  const metadata = bodiesForComponent(design, componentId);
  const count = Math.max(metadata.length, kernelBodies.length);
  const rows: CadBodyResult[] = [];
  for (let index = 0; index < count; index++) {
    const body = metadata[index];
    const kernel = kernelBodies[index];
    const material = body?.materialId
      ? findMaterial(design, body.materialId)
      : componentMaterial(design, isRootComponent(componentId) ? undefined : componentId);
    rows.push({
      index,
      kind: kernel?.kind ?? 'solid',
      mass: kernel?.mass ?? {
        volume: 0,
        area: 0,
        centroid: [0, 0, 0],
        inertia: [0, 0, 0],
        bbox: { min: [0, 0, 0], max: [0, 0, 0] },
      },
      bodyId:
        body?.id ?? `body-${isRootComponent(componentId) ? 'root' : componentId}-${index + 1}`,
      name: body?.name ?? `Body${index + 1}`,
      componentId: isRootComponent(componentId) ? undefined : componentId,
      materialId: material?.id,
      materialName: material?.name,
      visible: body?.visible ?? true,
      massGrams: kernel ? massGrams(kernel.mass.volume, material) : null,
    });
  }
  return rows;
}

/** Per-body properties readout: volume, area, mass, centroid, inertia. */
export function bodyProperties(row: CadBodyResult) {
  return {
    bodyId: row.bodyId,
    name: row.name,
    kind: row.kind,
    volumeMm3: row.mass.volume,
    areaMm2: row.mass.area,
    massGrams: row.massGrams,
    materialId: row.materialId ?? null,
    centroid: row.mass.centroid,
    inertiaMm5: row.mass.inertia,
    bbox: row.mass.bbox,
  };
}

/** Enrich a kernel recompute/assembly result with body metadata. */
export function enrichBodyResults(
  design: CadDesign,
  result: CadRecomputeResult,
): CadRecomputeResult {
  const kernelBodies = (result as { bodies?: CadKernelBody[] }).bodies;
  if (result.assembly) {
    const bodies: CadBodyResult[] = [];
    for (const instance of result.assembly.instances) {
      const componentId = instance.instanceId === '__root__' ? undefined : instance.instanceId;
      bodies.push(...reconcileBodies(design, instance.bodies ?? [], componentId));
    }
    return { ...result, bodies };
  }
  if (kernelBodies) return { ...result, bodies: reconcileBodies(design, kernelBodies) };
  return result;
}

/** Activate a component (or root): new features land in its timeline. */
export function activateComponent(design: CadDesign, componentId: string): CadDesign {
  if (isRootComponent(componentId)) return { ...design, activeComponentId: undefined };
  requireComponent(design, componentId);
  return { ...design, activeComponentId: componentId };
}

/** Stamp a new feature with the active component owner. */
export function stampActiveComponent<T extends CadFeature>(design: CadDesign, feature: T): T {
  const active = activeComponentId(design);
  if (active === ROOT_COMPONENT_ID) return feature;
  return { ...feature, componentId: active };
}

/** Append a feature into the active component timeline. */
export function appendFeature(
  design: CadDesign,
  feature: CadFeature,
): { document: CadDesign; feature: CadFeature } {
  const stamped = stampActiveComponent(design, feature);
  return { document: { ...design, features: [...design.features, stamped] }, feature: stamped };
}

/**
 * Stamp features that appeared between two document states (panel
 * sections append features without knowing the active component).
 */
export function stampNewFeatures(previous: CadDesign, next: CadDesign): CadDesign {
  const active = activeComponentId(next);
  if (active === ROOT_COMPONENT_ID) return next;
  const known = new Set(previous.features.map((feature) => feature.id));
  let changed = false;
  const features = next.features.map((feature) => {
    if (known.has(feature.id) || feature.componentId) return feature;
    changed = true;
    return { ...feature, componentId: active };
  });
  return changed ? { ...next, features } : next;
}

/** Features owned by a component (absent/'root' = root timeline). */
export function featuresForComponent(design: CadDesign, componentId?: string): CadFeature[] {
  return design.features.filter((feature) =>
    isRootComponent(componentId)
      ? isRootComponent(feature.componentId)
      : feature.componentId === componentId,
  );
}

/**
 * New component from a body: the body's recorded features (or, when
 * none are recorded, every feature its component owns) move into a
 * new definition; the instance sits under the body's old component
 * and the body record follows it.
 */
export function componentFromBody(
  design: CadDesign,
  bodyId: string,
  ids: { definitionId: string; instanceId: string; name: string },
): { document: CadDesign; movedFeatureIds: string[] } {
  const body = requireBody(design, bodyId);
  const definitions = design.componentDefinitions ?? [];
  const components = design.components ?? [];
  if (definitions.some((entry) => entry.id === ids.definitionId))
    throw new Error(`duplicate CAD component definition ${ids.definitionId}`);
  if (components.some((entry) => entry.id === ids.instanceId))
    throw new Error(`duplicate CAD component ${ids.instanceId}`);
  const owned = featuresForComponent(design, body.componentId);
  const movedIds = new Set(
    body.featureIds?.length
      ? body.featureIds.filter((id) => design.features.some((feature) => feature.id === id))
      : owned.map((feature) => feature.id),
  );
  const otherBodies = normalizeBodies(design).filter((entry) => entry.id !== bodyId);
  for (const other of otherBodies) {
    const shared = (other.featureIds ?? []).filter((id) => movedIds.has(id));
    if (shared.length)
      throw new Error(`body ${other.name} also uses feature(s) ${shared.join(', ')}`);
  }
  const moved = design.features
    .filter((feature) => movedIds.has(feature.id))
    .map((feature) => ({ ...feature, componentId: ids.instanceId }));
  const document: CadDesign = {
    ...design,
    features: design.features.filter((feature) => !movedIds.has(feature.id)),
    componentDefinitions: [
      ...definitions,
      { id: ids.definitionId, name: cleanName(ids.name, body.name), features: moved },
    ],
    components: [
      ...components,
      {
        id: ids.instanceId,
        name: cleanName(ids.name, body.name),
        definitionId: ids.definitionId,
        parentId: isRootComponent(body.componentId) ? undefined : body.componentId,
        transform: { translation: [0, 0, 0], rotation: [0, 0, 0] },
      },
    ],
    bodies: normalizeBodies(design).map((entry) =>
      entry.id === bodyId
        ? { ...entry, componentId: ids.instanceId, featureIds: [...movedIds] }
        : entry,
    ),
  };
  return { document, movedFeatureIds: [...movedIds] };
}

/**
 * Body to component conversion, reverse direction: dissolve an
 * instance back into bodies of its parent (or root). Definition
 * features return to the design timeline; joints and rigid-group
 * memberships referencing the instance are removed and reported.
 */
export function componentToBody(
  design: CadDesign,
  instanceId: string,
): { document: CadDesign; removedJointIds: string[]; removedGroupIds: string[] } {
  const instance = requireComponent(design, instanceId);
  const definitions = design.componentDefinitions ?? [];
  const definition = definitions.find((entry) => entry.id === instance.definitionId);
  const parentId = instance.parentId;
  const returned = (definition?.features ?? []).map((feature) => ({
    ...feature,
    ...(parentId === undefined ? {} : { componentId: parentId }),
  }));
  const definitionStillUsed = (design.components ?? []).some(
    (entry) => entry.id !== instanceId && entry.definitionId === instance.definitionId,
  );
  const removedJointIds = (design.joints ?? [])
    .filter(
      (joint) => joint.parentInstanceId === instanceId || joint.childInstanceId === instanceId,
    )
    .map((joint) => joint.id);
  const groups = normalizeRigidGroups(design);
  const removedGroupIds = groups
    .filter((group) => group.instanceIds.filter((id) => id !== instanceId).length < 2)
    .map((group) => group.id);
  const bodies = normalizeBodies(design).map((body) =>
    body.componentId === instanceId ? { ...body, componentId: parentId } : body,
  );
  if (!bodies.some((body) => body.componentId === parentId && body.name === instance.name)) {
    bodies.push({
      id: `body-from-${instanceId}`,
      name: instance.name,
      componentId: parentId,
      visible: true,
      featureIds: returned.map((feature) => feature.id),
    });
  }
  const document: CadDesign = {
    ...design,
    features: [...design.features, ...returned],
    componentDefinitions: definitionStillUsed
      ? definitions
      : definitions.filter((entry) => entry.id !== instance.definitionId),
    components: (design.components ?? [])
      .filter((entry) => entry.id !== instanceId)
      .map((entry) => (entry.parentId === instanceId ? { ...entry, parentId } : entry)),
    joints: (design.joints ?? []).filter((joint) => !removedJointIds.includes(joint.id)),
    rigidGroups: groups
      .filter((group) => !removedGroupIds.includes(group.id))
      .map((group) => ({
        ...group,
        instanceIds: group.instanceIds.filter((id) => id !== instanceId),
      })),
    bodies,
    activeComponentId:
      design.activeComponentId === instanceId ? parentId : design.activeComponentId,
  };
  return { document, removedJointIds, removedGroupIds };
}

/** Ground a component to the origin; snap resets its placement. */
export function groundComponent(
  design: CadDesign,
  instanceId: string,
  grounded: boolean,
  snapToOrigin = false,
): CadDesign {
  requireComponent(design, instanceId);
  return {
    ...design,
    components: (design.components ?? []).map((entry) =>
      entry.id === instanceId
        ? {
            ...entry,
            grounded,
            transform:
              grounded && snapToOrigin
                ? {
                    translation: [0, 0, 0] as [number, number, number],
                    rotation: [0, 0, 0] as [number, number, number],
                  }
                : entry.transform,
          }
        : entry,
    ),
  };
}

export function createRigidGroup(
  design: CadDesign,
  group: CadRigidGroup,
): { document: CadDesign; group: CadRigidGroup } {
  const groups = normalizeRigidGroups(design);
  if (groups.some((entry) => entry.id === group.id))
    throw new Error(`duplicate CAD rigid group ${group.id}`);
  const instanceIds = [...new Set(group.instanceIds)];
  if (instanceIds.length < 2) throw new Error('rigid group needs at least two components');
  for (const id of instanceIds) requireComponent(design, id);
  const next = { id: group.id, name: cleanName(group.name, 'Rigid group'), instanceIds };
  return { document: { ...design, rigidGroups: [...groups, next] }, group: next };
}

export function deleteRigidGroup(design: CadDesign, groupId: string): CadDesign {
  if (!normalizeRigidGroups(design).some((group) => group.id === groupId))
    throw new Error(`unknown CAD rigid group ${groupId}`);
  return {
    ...design,
    rigidGroups: normalizeRigidGroups(design).filter((group) => group.id !== groupId),
  };
}

/** Matrix → transform (Euler ZYX, matching CadTransform rotation). */
export function matrixToTransform(matrix: CadMatrix): CadTransform {
  const clamp = (value: number) => Math.min(1, Math.max(-1, value));
  const ry = Math.asin(clamp(-matrix[8]));
  const rx = Math.atan2(matrix[9], matrix[10]);
  const rz = Math.atan2(matrix[4], matrix[0]);
  const deg = (radians: number) => (radians * 180) / Math.PI;
  return {
    translation: [matrix[3], matrix[7], matrix[11]],
    rotation: [deg(rx), deg(ry), deg(rz)],
  };
}

/**
 * Move a rigid group: one delta transform applies to every member,
 * preserving relative placement. A grounded member blocks the move.
 */
export function moveRigidGroup(
  design: CadDesign,
  groupId: string,
  delta: CadTransform,
): { document: CadDesign; warnings: string[] } {
  const group = normalizeRigidGroups(design).find((entry) => entry.id === groupId);
  if (!group) throw new Error(`unknown CAD rigid group ${groupId}`);
  const members = group.instanceIds.map((id) => requireComponent(design, id));
  const grounded = members.filter((entry) => entry.grounded);
  if (grounded.length)
    throw new Error(
      `rigid group ${group.name} cannot move: ${grounded.map((entry) => entry.name).join(', ')} grounded`,
    );
  const warnings = (design.joints ?? [])
    .filter(
      (joint) =>
        !joint.suppressed &&
        group.instanceIds.includes(joint.childInstanceId) &&
        !group.instanceIds.includes(joint.parentInstanceId),
    )
    .map((joint) => `joint ${joint.name} drives a rigid-group member from outside the group`);
  const deltaMatrix = transformMatrix(delta);
  const moved = new Map(
    members.map((entry) => [
      entry.id,
      matrixToTransform(multiplyMatrix(deltaMatrix, transformMatrix(entry.transform))),
    ]),
  );
  return {
    document: {
      ...design,
      components: (design.components ?? []).map((entry) =>
        moved.has(entry.id) ? { ...entry, transform: moved.get(entry.id) as CadTransform } : entry,
      ),
    },
    warnings,
  };
}

/** Set a definition's independent origin transform. */
export function setComponentOrigin(
  design: CadDesign,
  definitionId: string,
  origin: CadTransform | null,
): CadDesign {
  const definitions = design.componentDefinitions ?? [];
  if (!definitions.some((entry) => entry.id === definitionId))
    throw new Error(`unknown CAD component definition ${definitionId}`);
  return {
    ...design,
    componentDefinitions: definitions.map((entry) =>
      entry.id === definitionId ? { ...entry, origin: origin ?? undefined } : entry,
    ),
  };
}

/**
 * Component origin planes/axes, independent of the root origin:
 * the definition origin frame (identity when unset), optionally
 * placed by an instance transform.
 */
export function componentOriginPlanes(
  design: CadDesign,
  definitionId: string,
  instanceId?: string,
) {
  const definition = (design.componentDefinitions ?? []).find((entry) => entry.id === definitionId);
  if (!definition) throw new Error(`unknown CAD component definition ${definitionId}`);
  let matrix = transformMatrix(
    definition.origin ?? { translation: [0, 0, 0], rotation: [0, 0, 0] },
  );
  if (instanceId) {
    const instance = requireComponent(design, instanceId);
    matrix = multiplyMatrix(transformMatrix(instance.transform), matrix);
  }
  const axis = (index: number): [number, number, number] => {
    const vector: [number, number, number] = [
      matrix[index] ?? 0,
      matrix[4 + index] ?? 0,
      matrix[8 + index] ?? 0,
    ];
    const length = Math.hypot(...vector) || 1;
    return [vector[0] / length, vector[1] / length, vector[2] / length];
  };
  const origin = applyMatrix(matrix, [0, 0, 0]);
  const axes = { x: axis(0), y: axis(1), z: axis(2) };
  return {
    definitionId,
    origin,
    axes,
    planes: [
      { name: 'XY' as const, origin, normal: axes.z, u: axes.x, v: axes.y },
      { name: 'XZ' as const, origin, normal: axes.y, u: axes.x, v: axes.z },
      { name: 'YZ' as const, origin, normal: axes.x, u: axes.y, v: axes.z },
    ],
    independent: definition.origin !== undefined,
  };
}

/** Structural diagnostics across bodies/groups/active/origins. */
export function validateBodies(design: CadDesign): string[] {
  const diagnostics: string[] = [];
  const bodies = normalizeBodies(design);
  const componentIds = new Set((design.components ?? []).map((entry) => entry.id));
  const featureIds = new Set(design.features.map((feature) => feature.id));
  const names = new Map<string, string>();
  for (const body of bodies) {
    const scope = isRootComponent(body.componentId) ? ROOT_COMPONENT_ID : body.componentId;
    const key = `${scope}:${body.name.toLowerCase()}`;
    if (names.has(key)) diagnostics.push(`duplicate body name ${body.name} in ${scope}`);
    names.set(key, body.id);
    if (!isRootComponent(body.componentId) && !componentIds.has(body.componentId as string))
      diagnostics.push(`body ${body.name} references missing component ${body.componentId}`);
    if (body.materialId && !findMaterial(design, body.materialId))
      diagnostics.push(`body ${body.name} references missing material ${body.materialId}`);
    for (const featureId of body.featureIds ?? [])
      if (!featureIds.has(featureId))
        diagnostics.push(`body ${body.name} references missing feature ${featureId}`);
  }
  for (const group of normalizeRigidGroups(design)) {
    if (group.instanceIds.length < 2)
      diagnostics.push(`rigid group ${group.name} has fewer than two components`);
    for (const id of group.instanceIds)
      if (!componentIds.has(id))
        diagnostics.push(`rigid group ${group.name} references missing component ${id}`);
  }
  if (
    !isRootComponent(design.activeComponentId) &&
    !componentIds.has(design.activeComponentId as string)
  )
    diagnostics.push(`active component ${design.activeComponentId} does not exist`);
  return [...new Set(diagnostics)];
}

export function bodiesCatalogue() {
  return {
    section: '§4 bodies and components in modelling',
    operations: [
      'list',
      'add',
      'rename',
      'assignMaterial',
      'setVisible',
      'remove',
      'componentFromBody',
      'componentToBody',
      'activate',
      'appendFeature',
      'ground',
      'rigidGroupCreate',
      'rigidGroupDelete',
      'rigidGroupMove',
      'setOrigin',
      'originPlanes',
      'properties',
      'validate',
    ],
    bodyIdentity: 'metadata order per component maps to kernel solids in compound order',
  };
}
