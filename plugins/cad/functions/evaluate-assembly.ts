import type { CadComponentInstance, CadDesign } from '../cad-types';
import type { CadAssemblyEvaluation, CadMatrix } from './assembly';
import { clampJointValues } from './clamp-joint-values';
import { identityMatrix } from './identity-matrix';
import { jointMotionMatrix } from './joint-motion-matrix';
import { multiplyMatrix } from './multiply-matrix';
import { transformMatrix } from './transform-matrix';

/**
 * Evaluate the assembly: hierarchy transforms, joint motion (motion
 * links applied first), suppression/phantom handling and diagnostics
 * for over-constraint (multiple joints on one child, joint on a
 * grounded instance, cycles, missing references, inverted limits).
 */
export function evaluateAssembly(design: CadDesign): CadAssemblyEvaluation {
  const diagnostics: string[] = [];
  const instances = design.components ?? [];
  const definitions = new Map((design.componentDefinitions ?? []).map((d) => [d.id, d]));
  const byId = new Map(instances.map((instance) => [instance.id, instance]));
  if (byId.size !== instances.length) diagnostics.push('duplicate component instance id');

  // Motion links couple driven joint channel 0 to the driver.
  const jointValues = new Map<string, [number, number, number]>();
  const joints = (design.joints ?? []).filter((joint) => !joint.suppressed);
  for (const joint of joints) jointValues.set(joint.id, [...joint.values]);
  for (const link of design.motionLinks ?? []) {
    const driver = jointValues.get(link.driverJointId);
    const driven = jointValues.get(link.drivenJointId);
    if (!driver || !driven) {
      diagnostics.push(`motion link ${link.id} references a missing or suppressed joint`);
      continue;
    }
    driven[0] = driver[0] * link.ratio + (link.offset ?? 0);
  }
  const jointStates = joints.map((joint) => {
    for (const [channel, limit] of (joint.limits ?? []).entries()) {
      if (limit.min !== undefined && limit.max !== undefined && limit.min > limit.max)
        diagnostics.push(`joint ${joint.name} channel ${channel} has inverted limits`);
    }
    const { values, clamped } = clampJointValues({
      ...joint,
      values: jointValues.get(joint.id) ?? joint.values,
    });
    if (clamped) diagnostics.push(`joint ${joint.name} value clamped to its limits`);
    return { joint, values, clamped };
  });

  const jointByChild = new Map<string, (typeof jointStates)[number]>();
  for (const state of jointStates) {
    const { joint } = state;
    if (!byId.has(joint.parentInstanceId) || !byId.has(joint.childInstanceId)) {
      diagnostics.push(`joint ${joint.name} references a missing component`);
      continue;
    }
    if (jointByChild.has(joint.childInstanceId)) {
      diagnostics.push(
        `component ${byId.get(joint.childInstanceId)?.name} is over-constrained: multiple joints drive it`,
      );
      continue;
    }
    jointByChild.set(joint.childInstanceId, state);
  }

  const evaluated = new Map<string, CadAssemblyEvaluation['instances'][number]>();
  const visiting = new Set<string>();
  const suppressedSubtree = new Set<string>();

  const evaluate = (instance: CadComponentInstance): CadMatrix | null => {
    const cached = evaluated.get(instance.id);
    if (cached) return cached.matrix;
    if (suppressedSubtree.has(instance.id)) return null;
    if (visiting.has(instance.id)) {
      diagnostics.push(`component hierarchy cycle at ${instance.name}`);
      return null;
    }
    visiting.add(instance.id);
    let matrix: CadMatrix | null = null;
    let depth = 0;
    let path = [instance.name];
    const jointState = jointByChild.get(instance.id);
    // Independent component origin (§4): definition origin frame sits
    // inside the instance placement, so placed geometry and origin
    // planes need not share the root origin.
    const originMatrix = transformMatrix(
      definitions.get(instance.definitionId)?.origin ?? {
        translation: [0, 0, 0],
        rotation: [0, 0, 0],
      },
    );
    if (instance.suppressed) {
      suppressedSubtree.add(instance.id);
    } else if (jointState && !instance.grounded) {
      const parent = byId.get(jointState.joint.parentInstanceId);
      const parentMatrix = parent ? evaluate(parent) : null;
      if (parent && parentMatrix) {
        const parentEntry = evaluated.get(parent.id);
        depth = (parentEntry?.depth ?? 0) + 1;
        path = [...(parentEntry?.path ?? [parent.name]), instance.name];
        matrix = multiplyMatrix(
          parentMatrix,
          multiplyMatrix(
            jointMotionMatrix(jointState.joint, jointState.values),
            multiplyMatrix(transformMatrix(jointState.joint.offset), originMatrix),
          ),
        );
      } else {
        suppressedSubtree.add(instance.id);
      }
    } else {
      if (jointState && instance.grounded)
        diagnostics.push(`joint ${jointState.joint.name} ignored: ${instance.name} is grounded`);
      const parent = instance.parentId ? byId.get(instance.parentId) : undefined;
      if (instance.parentId && !parent)
        diagnostics.push(`component ${instance.name} has a missing parent`);
      const parentMatrix = parent ? evaluate(parent) : identityMatrix();
      if (parent && !parentMatrix) {
        suppressedSubtree.add(instance.id);
      } else {
        const parentEntry = parent ? evaluated.get(parent.id) : undefined;
        depth = parent ? (parentEntry?.depth ?? 0) + 1 : 0;
        path = parent ? [...(parentEntry?.path ?? [parent.name]), instance.name] : path;
        matrix = multiplyMatrix(
          parentMatrix ?? identityMatrix(),
          multiplyMatrix(transformMatrix(instance.transform), originMatrix),
        );
      }
    }
    visiting.delete(instance.id);
    if (matrix) evaluated.set(instance.id, { instance, matrix, depth, path });
    return matrix;
  };

  for (const instance of instances) {
    if (!definitions.has(instance.definitionId))
      diagnostics.push(`component ${instance.name} references a missing definition`);
    evaluate(instance);
  }

  const bomMap = new Map<string, CadAssemblyEvaluation['bom'][number]>();
  for (const entry of evaluated.values()) {
    if (entry.instance.phantom) continue;
    const definition = definitions.get(entry.instance.definitionId);
    const row = bomMap.get(entry.instance.definitionId) ?? {
      definitionId: entry.instance.definitionId,
      name: definition?.name ?? entry.instance.name,
      quantity: 0,
      paths: [],
    };
    row.quantity += 1;
    row.paths.push(entry.path.join(' / '));
    bomMap.set(entry.instance.definitionId, row);
  }

  return {
    instances: [...evaluated.values()],
    joints: jointStates,
    diagnostics: [...new Set(diagnostics)],
    bom: [...bomMap.values()],
  };
}
