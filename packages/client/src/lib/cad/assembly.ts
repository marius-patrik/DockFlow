/**
 * Assembly evaluation (Fusion parity §8): component hierarchy, joint
 * motion with limits/rest, motion-link ratio coupling, over-constraint
 * diagnostics, BOM flattening and exploded-view transforms. Pure and
 * server-safe; geometry (compound, interference, clearance) runs in
 * the OCCT kernel from the world matrices computed here.
 * Matrices are row-major 4×4: p' = M·p.
 */
import type { CadComponentInstance, CadDesign, CadJoint, CadTransform } from '../cad-types';

/** Row-major 4×4 matrix: exactly 16 elements. */
export type CadMatrix = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

export const identityMatrix = (): CadMatrix => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

export function multiplyMatrix(a: CadMatrix, b: CadMatrix): CadMatrix {
  const out = new Array<number>(16).fill(0) as CadMatrix;
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < 4; col++)
      for (let k = 0; k < 4; k++)
        out[row * 4 + col] =
          (out[row * 4 + col] ?? 0) + (a[row * 4 + k] ?? 0) * (b[k * 4 + col] ?? 0);
  return out;
}

const rad = (degrees: number) => (degrees * Math.PI) / 180;

function rotationX(degrees: number): CadMatrix {
  const c = Math.cos(rad(degrees));
  const s = Math.sin(rad(degrees));
  return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0, 0, 0, 0, 1];
}
function rotationY(degrees: number): CadMatrix {
  const c = Math.cos(rad(degrees));
  const s = Math.sin(rad(degrees));
  return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1];
}
function rotationZ(degrees: number): CadMatrix {
  const c = Math.cos(rad(degrees));
  const s = Math.sin(rad(degrees));
  return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}
function translationMatrix(t: [number, number, number]): CadMatrix {
  return [1, 0, 0, t[0], 0, 1, 0, t[1], 0, 0, 1, t[2], 0, 0, 0, 1];
}

export function transformMatrix(transform: CadTransform): CadMatrix {
  const [rx, ry, rz] = transform.rotation;
  const rotation = multiplyMatrix(rotationZ(rz), multiplyMatrix(rotationY(ry), rotationX(rx)));
  return multiplyMatrix(translationMatrix(transform.translation), rotation);
}

export function applyMatrix(matrix: CadMatrix, point: [number, number, number]) {
  return [
    matrix[0] * point[0] + matrix[1] * point[1] + matrix[2] * point[2] + matrix[3],
    matrix[4] * point[0] + matrix[5] * point[1] + matrix[6] * point[2] + matrix[7],
    matrix[8] * point[0] + matrix[9] * point[1] + matrix[10] * point[2] + matrix[11],
  ] as [number, number, number];
}

function normalize(v: [number, number, number], label: string): [number, number, number] {
  const length = Math.hypot(...v);
  if (length < 1e-12) throw new Error(`${label} must be a non-zero vector`);
  return [v[0] / length, v[1] / length, v[2] / length];
}

/** Rotation about an arbitrary axis through a point (Rodrigues). */
function axisRotation(
  axis: [number, number, number],
  origin: [number, number, number],
  degrees: number,
): CadMatrix {
  const [x, y, z] = normalize(axis, 'joint axis');
  const c = Math.cos(rad(degrees));
  const s = Math.sin(rad(degrees));
  const t = 1 - c;
  const r: CadMatrix = [
    t * x * x + c,
    t * x * y - s * z,
    t * x * z + s * y,
    0,
    t * x * y + s * z,
    t * y * y + c,
    t * y * z - s * x,
    0,
    t * x * z - s * y,
    t * y * z + s * x,
    t * z * z + c,
    0,
    0,
    0,
    0,
    1,
  ];
  const toOrigin = translationMatrix([-origin[0], -origin[1], -origin[2]]);
  return multiplyMatrix(translationMatrix(origin), multiplyMatrix(r, toOrigin));
}

/** Clamp joint channels to limits; rest fills an unset (NaN) channel. */
export function clampJointValues(joint: CadJoint): {
  values: [number, number, number];
  clamped: boolean;
} {
  let clamped = false;
  const values = joint.values.map((value, channel) => {
    const limit = joint.limits?.[channel];
    let next = Number.isFinite(value) ? value : (limit?.rest ?? 0);
    if (limit?.min !== undefined && next < limit.min) next = limit.min;
    if (limit?.max !== undefined && next > limit.max) next = limit.max;
    if (next !== value) clamped = true;
    return next;
  }) as [number, number, number];
  return { values, clamped };
}

/** Motion matrix for a joint at the given (already clamped) values. */
export function jointMotionMatrix(joint: CadJoint, values: [number, number, number]): CadMatrix {
  const axis = normalize(joint.axis, 'joint axis');
  const [v0, v1, v2] = values;
  switch (joint.type) {
    case 'rigid':
      return identityMatrix();
    case 'revolute':
      return axisRotation(axis, joint.origin, v0);
    case 'slider':
      return translationMatrix([axis[0] * v0, axis[1] * v0, axis[2] * v0]);
    case 'cylindrical':
      return multiplyMatrix(
        translationMatrix([axis[0] * v1, axis[1] * v1, axis[2] * v1]),
        axisRotation(axis, joint.origin, v0),
      );
    case 'pin-slot': {
      const slot = normalize(joint.slotDirection ?? axis, 'slot direction');
      return multiplyMatrix(
        translationMatrix([slot[0] * v1, slot[1] * v1, slot[2] * v1]),
        axisRotation(axis, joint.origin, v0),
      );
    }
    case 'planar': {
      const seed: [number, number, number] = Math.abs(axis[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
      const u = normalize(
        [
          axis[1] * seed[2] - axis[2] * seed[1],
          axis[2] * seed[0] - axis[0] * seed[2],
          axis[0] * seed[1] - axis[1] * seed[0],
        ],
        'planar u axis',
      );
      const w: [number, number, number] = [
        axis[1] * u[2] - axis[2] * u[1],
        axis[2] * u[0] - axis[0] * u[2],
        axis[0] * u[1] - axis[1] * u[0],
      ];
      return multiplyMatrix(
        translationMatrix([u[0] * v0 + w[0] * v1, u[1] * v0 + w[1] * v1, u[2] * v0 + w[2] * v1]),
        axisRotation(axis, joint.origin, v2),
      );
    }
    case 'ball': {
      const rotation = multiplyMatrix(rotationZ(v2), multiplyMatrix(rotationY(v1), rotationX(v0)));
      return multiplyMatrix(
        translationMatrix(joint.origin),
        multiplyMatrix(
          rotation,
          translationMatrix([-joint.origin[0], -joint.origin[1], -joint.origin[2]]),
        ),
      );
    }
  }
}

export interface CadAssemblyEvaluation {
  instances: Array<{
    instance: CadComponentInstance;
    matrix: CadMatrix;
    depth: number;
    path: string[];
  }>;
  joints: Array<{
    joint: CadJoint;
    values: [number, number, number];
    clamped: boolean;
  }>;
  diagnostics: string[];
  bom: Array<{ definitionId: string; name: string; quantity: number; paths: string[] }>;
}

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

/**
 * Exploded view: offset each instance away from the assembly centre
 * (mean instance origin) by factor × its distance, deeper instances
 * travelling further. Returns instanceId → exploded matrix.
 */
export function explodeAssembly(
  evaluation: CadAssemblyEvaluation,
  factor: number,
): Record<string, CadMatrix> {
  const origins = evaluation.instances.map((entry) => applyMatrix(entry.matrix, [0, 0, 0]));
  const centre = [0, 1, 2].map(
    (axis) =>
      origins.reduce((sum, origin) => sum + (origin[axis] ?? 0), 0) / Math.max(1, origins.length),
  );
  const out: Record<string, CadMatrix> = {};
  evaluation.instances.forEach((entry, index) => {
    const origin = origins[index]!;
    const delta = origin.map(
      (value, axis) => (value - (centre[axis] ?? 0)) * factor * (1 + entry.depth * 0.5),
    ) as [number, number, number];
    out[entry.instance.id] = multiplyMatrix(translationMatrix(delta), entry.matrix);
  });
  return out;
}
