import { primitiveMesh } from '../primitive-mesh';
import type { BlenderGeometryNode, Vec3 } from '../scene-types';
import type {
  AttributeType,
  FieldContext,
  FieldValue,
  GeometryDomain,
  GeometryValue,
  SocketValue,
} from './part-01';
import {
  cloneGeometry,
  emptyGeometry,
  evalField,
  faceContexts,
  geometryFromMesh,
  hash01,
  instanceContexts,
  isField,
  isGeometry,
  MAX_INSTANCES,
  pointContexts,
  toBool,
  toNumber,
  toVec3,
} from './part-01';
import type { EvalEnv } from './part-02';
import {
  circleMesh,
  fieldOf,
  gridMesh,
  joinGeometries,
  mathOp,
  realizeGeometry,
  rotateVec,
  transformMesh,
  vectorMathOp,
} from './part-02';

export function evaluateNode(
  node: BlenderGeometryNode,
  inputs: Record<string, SocketValue>,
  env: EvalEnv,
): Record<string, SocketValue> {
  const get = (name: string): SocketValue | undefined => inputs[name];
  const geometryIn = (name = 'Geometry'): GeometryValue => {
    const v = get(name);
    return isGeometry(v) ? v : emptyGeometry();
  };
  const scalar = (name: string, fallback = 0): number => {
    const v = get(name);
    return isField(v) || isGeometry(v) ? fallback : toNumber(v as FieldValue, fallback);
  };
  const vector = (name: string, fallback: Vec3 = [0, 0, 0]): Vec3 => {
    const v = get(name);
    return isField(v) || isGeometry(v)
      ? ([...fallback] as Vec3)
      : toVec3(v as FieldValue, fallback);
  };
  const text = (name: string): string => {
    const v = get(name);
    return typeof v === 'string' ? v : '';
  };
  const prop = (name: string, fallback: string): string =>
    typeof node.props[name] === 'string' ? (node.props[name] as string) : fallback;

  switch (node.type) {
    case 'groupInput': {
      const out: Record<string, SocketValue> = { Geometry: cloneGeometry(env.inputGeometry) };
      for (const socket of env.group.interface.inputs) {
        if (socket.type === 'geometry') continue;
        out[socket.name] = (env.interfaceInputs[socket.name] ?? socket.default ?? 0) as FieldValue;
      }
      return out;
    }
    case 'groupOutput':
    case 'viewer': {
      const g = geometryIn();
      if (node.type === 'viewer') env.viewer = cloneGeometry(g);
      return { Geometry: g };
    }
    case 'warning': {
      const g = geometryIn();
      const show = get('Show');
      const contexts = pointContexts(g);
      const any =
        contexts.some((ctx) => toBool(evalField(show, ctx))) ||
        (contexts.length === 0 &&
          toBool(
            evalField(show, {
              index: 0,
              position: [0, 0, 0],
              normal: [0, 1, 0],
              attributes: {},
              domain: 'point',
            }),
          ));
      if (any) env.warnings.push(text('Message') || 'Warning');
      return { Geometry: g };
    }
    case 'position':
      return { Position: fieldOf((ctx) => ctx.position) };
    case 'index':
      return { Index: fieldOf((ctx) => ctx.index) };
    case 'id':
      return {
        ID: fieldOf((ctx) => {
          const attr = ctx.attributes.id;
          const v = attr?.domain === ctx.domain ? attr.values[ctx.index] : undefined;
          return typeof v === 'number' ? v : ctx.index;
        }),
      };
    case 'normal':
      return { Normal: fieldOf((ctx) => ctx.normal) };
    case 'namedAttribute': {
      const name = text('Name');
      const read = (ctx: FieldContext): FieldValue => {
        const attr = ctx.attributes[name];
        if (!attr || attr.domain !== ctx.domain)
          return prop('dataType', 'float') === 'vector' ? [0, 0, 0] : 0;
        return (attr.values[ctx.index] ?? 0) as FieldValue;
      };
      return {
        Value: fieldOf((ctx) => toNumber(read(ctx))),
        Vector: fieldOf((ctx) => toVec3(read(ctx))),
        Exists: fieldOf((ctx) =>
          Boolean(ctx.attributes[name] && ctx.attributes[name]?.domain === ctx.domain),
        ),
      };
    }
    case 'sceneTime':
      return { Seconds: env.frame / 24, Frame: env.frame };
    case 'isViewport':
      return { 'Is Viewport': env.isViewport };
    case 'objectInfo': {
      const ref = text('Object');
      const object = env.document.objects.find((o) => o.id === ref || o.name === ref);
      if (!object) {
        env.warnings.push(`Object Info: object "${ref}" not found`);
        return { Location: [0, 0, 0], Scale: [1, 1, 1], Geometry: emptyGeometry() };
      }
      const mesh =
        object.mesh ??
        (object.primitive ? primitiveMesh(object.primitive) : { vertices: [], faces: [] });
      return {
        Location: object.transform.position,
        Scale: object.transform.scale,
        Geometry: geometryFromMesh(
          transformMesh(
            mesh,
            object.transform.position,
            object.transform.rotation,
            object.transform.scale,
          ),
        ),
      };
    }
    case 'value':
      return { Value: get('Value') ?? 0 };
    case 'vector':
      return { Vector: get('Vector') ?? [0, 0, 0] };
    case 'randomValue': {
      const min = get('Min');
      const max = get('Max');
      const seed = Math.floor(scalar('Seed'));
      return {
        Value: fieldOf((ctx) => {
          const lo = toNumber(evalField(min, ctx));
          const hi = toNumber(evalField(max, ctx), 1);
          return lo + hash01(seed, ctx.index) * (hi - lo);
        }),
        Vector: fieldOf((ctx) => {
          const lo = toNumber(evalField(min, ctx));
          const hi = toNumber(evalField(max, ctx), 1);
          return [0, 1, 2].map(
            (axis) => lo + hash01(seed, ctx.index, axis + 1) * (hi - lo),
          ) as Vec3;
        }),
      };
    }
    case 'math': {
      const op = prop('operation', 'add');
      const a = get('A');
      const b = get('B');
      if (!isField(a) && !isField(b)) return { Value: mathOp(op, scalar('A'), scalar('B', 1)) };
      return {
        Value: fieldOf((ctx) =>
          mathOp(op, toNumber(evalField(a, ctx)), toNumber(evalField(b, ctx), 1)),
        ),
      };
    }
    case 'vectorMath': {
      const op = prop('operation', 'add');
      const a = get('A');
      const b = get('B');
      if (!isField(a) && !isField(b)) {
        const r = vectorMathOp(op, vector('A'), vector('B'));
        return { Vector: r.vector, Value: r.value };
      }
      return {
        Vector: fieldOf(
          (ctx) => vectorMathOp(op, toVec3(evalField(a, ctx)), toVec3(evalField(b, ctx))).vector,
        ),
        Value: fieldOf(
          (ctx) => vectorMathOp(op, toVec3(evalField(a, ctx)), toVec3(evalField(b, ctx))).value,
        ),
      };
    }
    case 'booleanMath': {
      const op = prop('operation', 'and');
      const a = get('A');
      const b = get('B');
      const apply = (x: boolean, y: boolean) =>
        op === 'or'
          ? x || y
          : op === 'not'
            ? !x
            : op === 'xor'
              ? x !== y
              : op === 'nand'
                ? !(x && y)
                : op === 'nor'
                  ? !(x || y)
                  : op === 'xnor'
                    ? x === y
                    : op === 'imply'
                      ? !x || y
                      : x && y;
      return {
        Boolean: fieldOf((ctx) => apply(toBool(evalField(a, ctx)), toBool(evalField(b, ctx)))),
      };
    }
    case 'compare': {
      const op = prop('operation', 'lessThan');
      const a = get('A');
      const b = get('B');
      const apply = (x: number, y: number) =>
        op === 'greaterThan'
          ? x > y
          : op === 'lessEqual'
            ? x <= y
            : op === 'greaterEqual'
              ? x >= y
              : op === 'equal'
                ? Math.abs(x - y) < 1e-6
                : op === 'notEqual'
                  ? Math.abs(x - y) >= 1e-6
                  : x < y;
      return {
        Result: fieldOf((ctx) => apply(toNumber(evalField(a, ctx)), toNumber(evalField(b, ctx)))),
      };
    }
    case 'switch': {
      const sw = get('Switch');
      const f = get('False');
      const t = get('True');
      return {
        Output: fieldOf((ctx) =>
          toBool(evalField(sw, ctx)) ? evalField(t, ctx) : evalField(f, ctx),
        ),
      };
    }
    case 'mapRange': {
      const clamp = node.props.clamp !== false;
      const names = ['Value', 'From Min', 'From Max', 'To Min', 'To Max'] as const;
      const vals = names.map((n) => get(n));
      return {
        Result: fieldOf((ctx) => {
          const [v, fMin, fMax, tMin, tMax] = vals.map((x) => toNumber(evalField(x, ctx)));
          const t =
            (fMax as number) === fMin
              ? 0
              : ((v as number) - (fMin as number)) / ((fMax as number) - (fMin as number));
          const tc = clamp ? Math.max(0, Math.min(1, t)) : t;
          return (tMin as number) + tc * ((tMax as number) - (tMin as number));
        }),
      };
    }
    case 'clamp': {
      const v = get('Value');
      const lo = get('Min');
      const hi = get('Max');
      return {
        Result: fieldOf((ctx) =>
          Math.max(
            toNumber(evalField(lo, ctx)),
            Math.min(toNumber(evalField(hi, ctx), 1), toNumber(evalField(v, ctx))),
          ),
        ),
      };
    }
    case 'combineXYZ': {
      const x = get('X');
      const y = get('Y');
      const z = get('Z');
      return {
        Vector: fieldOf(
          (ctx) =>
            [
              toNumber(evalField(x, ctx)),
              toNumber(evalField(y, ctx)),
              toNumber(evalField(z, ctx)),
            ] as Vec3,
        ),
      };
    }
    case 'separateXYZ': {
      const v = get('Vector');
      return {
        X: fieldOf((ctx) => toVec3(evalField(v, ctx))[0]),
        Y: fieldOf((ctx) => toVec3(evalField(v, ctx))[1]),
        Z: fieldOf((ctx) => toVec3(evalField(v, ctx))[2]),
      };
    }
    case 'combineColor': {
      const r = get('Red');
      const g = get('Green');
      const b = get('Blue');
      return {
        Color: fieldOf(
          (ctx) =>
            [
              toNumber(evalField(r, ctx)),
              toNumber(evalField(g, ctx)),
              toNumber(evalField(b, ctx)),
            ] as Vec3,
        ),
      };
    }
    case 'separateColor': {
      const v = get('Color');
      return {
        Red: fieldOf((ctx) => toVec3(evalField(v, ctx))[0]),
        Green: fieldOf((ctx) => toVec3(evalField(v, ctx))[1]),
        Blue: fieldOf((ctx) => toVec3(evalField(v, ctx))[2]),
      };
    }
    case 'cube': {
      const size = vector('Size', [1, 1, 1]);
      return {
        Mesh: geometryFromMesh(transformMesh(primitiveMesh('cube'), [0, 0, 0], [0, 0, 0], size)),
      };
    }
    case 'grid':
      return {
        Mesh: geometryFromMesh(
          gridMesh(vector('Size', [1, 1, 1]), scalar('Vertices X', 3), scalar('Vertices Y', 3)),
        ),
      };
    case 'uvSphere': {
      const r = scalar('Radius', 0.5) * 2;
      return {
        Mesh: geometryFromMesh(
          transformMesh(primitiveMesh('sphere'), [0, 0, 0], [0, 0, 0], [r, r, r]),
        ),
      };
    }
    case 'cylinder': {
      const r = scalar('Radius', 0.5) * 2;
      return {
        Mesh: geometryFromMesh(
          transformMesh(
            primitiveMesh('cylinder'),
            [0, 0, 0],
            [0, 0, 0],
            [r, scalar('Depth', 1), r],
          ),
        ),
      };
    }
    case 'cone': {
      const r = scalar('Radius', 0.5) * 2;
      return {
        Mesh: geometryFromMesh(
          transformMesh(primitiveMesh('cone'), [0, 0, 0], [0, 0, 0], [r, scalar('Depth', 1), r]),
        ),
      };
    }
    case 'circle':
      return { Mesh: geometryFromMesh(circleMesh(scalar('Vertices', 32), scalar('Radius', 0.5))) };
    case 'points': {
      const count = Math.max(0, Math.min(MAX_INSTANCES, Math.floor(scalar('Count', 10))));
      const spacing = vector('Spacing', [0.5, 0, 0]);
      const vertices: Vec3[] = Array.from({ length: count }, (_, i) => [
        spacing[0] * i,
        spacing[1] * i,
        spacing[2] * i,
      ]);
      const g = geometryFromMesh({ vertices, faces: [] });
      g.attributes.id = { domain: 'point', type: 'int', values: vertices.map((_, i) => i) };
      return { Points: g };
    }
    case 'joinGeometry':
      return {
        Geometry: joinGeometries(geometryIn('Geometry'), geometryIn('Geometry 2'), env.warnings),
      };
    case 'transformGeometry': {
      const g = cloneGeometry(geometryIn());
      const t = vector('Translation');
      const r = vector('Rotation');
      const s = vector('Scale', [1, 1, 1]);
      g.mesh = transformMesh(g.mesh, t, r, s);
      for (const instance of g.instances) {
        instance.position = (() => {
          const scaled: Vec3 = [
            instance.position[0] * s[0],
            instance.position[1] * s[1],
            instance.position[2] * s[2],
          ];
          const rotated = rotateVec(scaled, r);
          return [rotated[0] + t[0], rotated[1] + t[1], rotated[2] + t[2]];
        })();
        instance.rotation = [
          instance.rotation[0] + r[0],
          instance.rotation[1] + r[1],
          instance.rotation[2] + r[2],
        ];
        instance.scale = [
          instance.scale[0] * s[0],
          instance.scale[1] * s[1],
          instance.scale[2] * s[2],
        ];
      }
      return { Geometry: g };
    }
    case 'setPosition': {
      const g = cloneGeometry(geometryIn());
      const selection = get('Selection');
      const position = get('Position');
      const offset = get('Offset');
      const usePosition = node.props.usePosition === true;
      pointContexts(g).forEach((ctx, i) => {
        if (!toBool(evalField(selection, ctx), true)) return;
        const base = usePosition ? toVec3(evalField(position, ctx), ctx.position) : ctx.position;
        const off = toVec3(evalField(offset, ctx));
        g.mesh.vertices[i] = [base[0] + off[0], base[1] + off[1], base[2] + off[2]];
      });
      return { Geometry: g };
    }
    case 'deleteGeometry':
    case 'separateGeometry': {
      const g = geometryIn();
      const selection = get('Selection');
      const domain = prop('domain', 'point');
      const split = (keepSelected: boolean): GeometryValue => {
        if (domain === 'face' && node.type === 'deleteGeometry') {
          const out = cloneGeometry(g);
          const contexts = faceContexts(g);
          out.mesh.faces = g.mesh.faces.filter(
            (_, i) => toBool(evalField(selection, contexts[i] as FieldContext)) !== keepSelected,
          );
          if (out.mesh.faceMaterialIndices) {
            out.mesh.faceMaterialIndices = out.mesh.faceMaterialIndices.filter(
              (_, i) => toBool(evalField(selection, contexts[i] as FieldContext)) !== keepSelected,
            );
          }
          return out;
        }
        const contexts = pointContexts(g);
        const keep = g.mesh.vertices.map(
          (_, i) =>
            toBool(
              evalField(selection, contexts[i] as FieldContext),
              node.type === 'separateGeometry',
            ) === keepSelected,
        );
        const remap = new Map<number, number>();
        const vertices: Vec3[] = [];
        g.mesh.vertices.forEach((v, i) => {
          if (keep[i]) {
            remap.set(i, vertices.length);
            vertices.push([...v] as Vec3);
          }
        });
        const faces = g.mesh.faces
          .filter((face) => face.every((v) => keep[v]))
          .map((face) => face.map((v) => remap.get(v) as number));
        const out = geometryFromMesh({
          vertices,
          faces,
          ...(g.mesh.shadeSmooth !== undefined ? { shadeSmooth: g.mesh.shadeSmooth } : {}),
        });
        for (const [name, attr] of Object.entries(g.attributes)) {
          if (attr.domain === 'point')
            out.attributes[name] = { ...attr, values: attr.values.filter((_, i) => keep[i]) };
          else if (attr.domain === 'instance')
            out.attributes[name] = { ...attr, values: [...attr.values] };
        }
        out.instances = cloneGeometry(g).instances;
        return out;
      };
      if (node.type === 'deleteGeometry') return { Geometry: split(false) };
      return { Selection: split(true), Inverted: split(false) };
    }
    case 'duplicateElements': {
      const g = geometryIn();
      const amount = Math.max(0, Math.min(1000, Math.floor(scalar('Amount', 1))));
      const selection = get('Selection');
      const contexts = pointContexts(g);
      const selected = g.mesh.vertices.filter((_, i) =>
        toBool(evalField(selection, contexts[i] as FieldContext), true),
      );
      let out = cloneGeometry(g);
      for (let copy = 0; copy < amount; copy++) {
        out = joinGeometries(
          out,
          geometryFromMesh({ vertices: selected.map((v) => [...v] as Vec3), faces: [] }),
          env.warnings,
        );
      }
      return { Geometry: out };
    }
    case 'mergeByDistance': {
      const g = cloneGeometry(geometryIn());
      const distance = Math.max(0, scalar('Distance', 0.001));
      const remap: number[] = [];
      const vertices: Vec3[] = [];
      g.mesh.vertices.forEach((v) => {
        const found = vertices.findIndex(
          (u) => Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]) <= distance,
        );
        if (found >= 0) remap.push(found);
        else {
          remap.push(vertices.length);
          vertices.push([...v] as Vec3);
        }
      });
      g.mesh.vertices = vertices;
      g.mesh.faces = g.mesh.faces
        .map((face) => [...new Set(face.map((v) => remap[v] as number))])
        .filter((face) => face.length >= 3);
      for (const attr of Object.values(g.attributes)) {
        if (attr.domain === 'point')
          attr.values = vertices.map((_, i) => attr.values[remap.indexOf(i)] ?? 0);
      }
      return { Geometry: g };
    }
    case 'boundingBox': {
      const g = realizeGeometry(geometryIn(), env.warnings);
      if (g.mesh.vertices.length === 0)
        return { 'Bounding Box': emptyGeometry(), Min: [0, 0, 0], Max: [0, 0, 0] };
      const min: Vec3 = [Infinity, Infinity, Infinity];
      const max: Vec3 = [-Infinity, -Infinity, -Infinity];
      for (const v of g.mesh.vertices)
        for (let axis = 0; axis < 3; axis++) {
          min[axis] = Math.min(min[axis] as number, v[axis] as number);
          max[axis] = Math.max(max[axis] as number, v[axis] as number);
        }
      const center: Vec3 = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
      const size: Vec3 = [
        max[0] - min[0] || 0.001,
        max[1] - min[1] || 0.001,
        max[2] - min[2] || 0.001,
      ];
      return {
        'Bounding Box': geometryFromMesh(
          transformMesh(primitiveMesh('cube'), center, [0, 0, 0], size),
        ),
        Min: min,
        Max: max,
      };
    }
    case 'realizeInstances':
      return { Geometry: realizeGeometry(geometryIn(), env.warnings) };
    case 'geometryToInstance': {
      const g = realizeGeometry(geometryIn(), env.warnings);
      const out = emptyGeometry();
      out.instances = [
        { mesh: g.mesh, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      ];
      return { Instances: out };
    }
    case 'setShadeSmooth': {
      const g = cloneGeometry(geometryIn());
      const selection = get('Shade Smooth');
      g.mesh.shadeSmooth = toBool(
        evalField(
          selection,
          pointContexts(g)[0] ?? {
            index: 0,
            position: [0, 0, 0],
            normal: [0, 1, 0],
            attributes: {},
            domain: 'point',
          },
        ),
        true,
      );
      return { Geometry: g };
    }
    case 'setMaterialIndex': {
      const g = cloneGeometry(geometryIn());
      const selection = get('Selection');
      const indexValue = get('Material Index');
      const contexts = faceContexts(g);
      g.mesh.faceMaterialIndices = g.mesh.faces.map((_, i) => {
        const ctx = contexts[i] as FieldContext;
        return toBool(evalField(selection, ctx), true)
          ? Math.max(0, Math.floor(toNumber(evalField(indexValue, ctx))))
          : (g.mesh.faceMaterialIndices?.[i] ?? 0);
      });
      return { Geometry: g };
    }
    case 'distributePointsOnFaces': {
      const g = geometryIn('Mesh');
      const density = Math.max(0, scalar('Density', 10));
      const seed = Math.floor(scalar('Seed'));
      const vertices: Vec3[] = [];
      const normals: Vec3[] = [];
      let counter = 0;
      for (const face of g.mesh.faces) {
        // Fan-triangulate; count ∝ area × density, seeded barycentric samples.
        for (let i = 1; i + 1 < face.length; i++) {
          const a = g.mesh.vertices[face[0] as number] as Vec3;
          const b = g.mesh.vertices[face[i] as number] as Vec3;
          const c = g.mesh.vertices[face[i + 1] as number] as Vec3;
          const ab: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
          const ac: Vec3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
          const cross: Vec3 = [
            ab[1] * ac[2] - ab[2] * ac[1],
            ab[2] * ac[0] - ab[0] * ac[2],
            ab[0] * ac[1] - ab[1] * ac[0],
          ];
          const area = Math.hypot(cross[0], cross[1], cross[2]) / 2;
          const count = Math.min(MAX_INSTANCES - vertices.length, Math.round(area * density));
          const nLen = Math.hypot(cross[0], cross[1], cross[2]) || 1;
          for (let s = 0; s < count; s++) {
            const r1 = Math.sqrt(hash01(seed, counter, 11));
            const r2 = hash01(seed, counter, 12);
            const wa = 1 - r1;
            const wb = r1 * (1 - r2);
            const wc = r1 * r2;
            vertices.push([
              a[0] * wa + b[0] * wb + c[0] * wc,
              a[1] * wa + b[1] * wb + c[1] * wc,
              a[2] * wa + b[2] * wb + c[2] * wc,
            ]);
            normals.push([cross[0] / nLen, cross[1] / nLen, cross[2] / nLen]);
            counter++;
          }
          if (vertices.length >= MAX_INSTANCES)
            env.warnings.push(`Distribute Points capped at ${MAX_INSTANCES} points`);
        }
      }
      const out = geometryFromMesh({ vertices, faces: [] });
      out.attributes.id = { domain: 'point', type: 'int', values: vertices.map((_, i) => i) };
      out.attributes.normal = { domain: 'point', type: 'vector', values: normals };
      return {
        Points: out,
        Normal: fieldOf((ctx) => (ctx.attributes.normal?.values[ctx.index] as Vec3) ?? ctx.normal),
      };
    }
    case 'instanceOnPoints': {
      const points = geometryIn('Points');
      const instanceGeo = realizeGeometry(geometryIn('Instance'), env.warnings);
      const selection = get('Selection');
      const rotation = get('Rotation');
      const scale = get('Scale');
      const out = emptyGeometry();
      const contexts = pointContexts(points);
      points.mesh.vertices.forEach((position, i) => {
        if (out.instances.length >= MAX_INSTANCES) return;
        const ctx = contexts[i] as FieldContext;
        if (!toBool(evalField(selection, ctx), true)) return;
        out.instances.push({
          mesh: instanceGeo.mesh,
          position: [...position] as Vec3,
          rotation: toVec3(evalField(rotation, ctx)),
          scale: toVec3(evalField(scale, ctx), [1, 1, 1]),
        });
      });
      if (points.mesh.vertices.length > MAX_INSTANCES)
        env.warnings.push(`Instance on Points capped at ${MAX_INSTANCES} instances`);
      for (const [name, attr] of Object.entries(points.attributes)) {
        if (attr.domain === 'point')
          out.attributes[name] = {
            domain: 'instance',
            type: attr.type,
            values: [...attr.values].slice(0, out.instances.length),
          };
      }
      return { Instances: out };
    }
    case 'rotateInstances':
    case 'scaleInstances':
    case 'translateInstances': {
      const g = cloneGeometry(geometryIn('Instances'));
      const selection = get('Selection');
      const value = get(
        node.type === 'rotateInstances'
          ? 'Rotation'
          : node.type === 'scaleInstances'
            ? 'Scale'
            : 'Translation',
      );
      const contexts = instanceContexts(g);
      g.instances.forEach((instance, i) => {
        const ctx = contexts[i] as FieldContext;
        if (!toBool(evalField(selection, ctx), true)) return;
        const v = toVec3(
          evalField(value, ctx),
          node.type === 'scaleInstances' ? [1, 1, 1] : [0, 0, 0],
        );
        if (node.type === 'rotateInstances')
          instance.rotation = [
            instance.rotation[0] + v[0],
            instance.rotation[1] + v[1],
            instance.rotation[2] + v[2],
          ];
        else if (node.type === 'scaleInstances')
          instance.scale = [
            instance.scale[0] * v[0],
            instance.scale[1] * v[1],
            instance.scale[2] * v[2],
          ];
        else
          instance.position = [
            instance.position[0] + v[0],
            instance.position[1] + v[1],
            instance.position[2] + v[2],
          ];
      });
      return { Instances: g };
    }
    case 'instancesToPoints': {
      const g = geometryIn('Instances');
      const out = geometryFromMesh({
        vertices: g.instances.map((i) => [...i.position] as Vec3),
        faces: [],
      });
      out.attributes.id = { domain: 'point', type: 'int', values: g.instances.map((_, i) => i) };
      return { Points: out };
    }
    case 'storeNamedAttribute': {
      const g = cloneGeometry(geometryIn());
      const name = text('Name') || 'attribute';
      const domain = (prop('domain', 'point') === 'face' ? 'face' : 'point') as GeometryDomain;
      const dataType = prop('dataType', 'float') as AttributeType;
      const selection = get('Selection');
      const value = dataType === 'vector' || dataType === 'color' ? get('Vector') : get('Value');
      const contexts = domain === 'face' ? faceContexts(g) : pointContexts(g);
      const existing = g.attributes[name];
      const values = contexts.map((ctx, i) => {
        if (!toBool(evalField(selection, ctx), true)) {
          return (
            (existing?.domain === domain ? existing.values[i] : undefined) ??
            (dataType === 'vector' || dataType === 'color'
              ? ([0, 0, 0] as Vec3)
              : dataType === 'bool'
                ? false
                : 0)
          );
        }
        const raw = evalField(value, ctx);
        return dataType === 'vector' || dataType === 'color'
          ? toVec3(raw)
          : dataType === 'bool'
            ? toBool(raw)
            : dataType === 'int'
              ? Math.floor(toNumber(raw))
              : toNumber(raw);
      });
      g.attributes[name] = { domain, type: dataType, values };
      return { Geometry: g };
    }
    case 'removeNamedAttribute': {
      const g = cloneGeometry(geometryIn());
      delete g.attributes[text('Name')];
      return { Geometry: g };
    }
    case 'captureAttribute': {
      const g = cloneGeometry(geometryIn());
      const value = get('Value');
      const contexts = pointContexts(g);
      const captured = contexts.map((ctx) => toNumber(evalField(value, ctx)));
      g.attributes.__captured = { domain: 'point', type: 'float', values: captured };
      return {
        Geometry: g,
        Attribute: fieldOf((ctx) => {
          const attr = ctx.attributes.__captured;
          return attr?.domain === ctx.domain ? toNumber(attr.values[ctx.index] as FieldValue) : 0;
        }),
      };
    }
    case 'attributeStatistic': {
      const g = geometryIn();
      const selection = get('Selection');
      const attribute = get('Attribute');
      const values = pointContexts(g)
        .filter((ctx) => toBool(evalField(selection, ctx), true))
        .map((ctx) => toNumber(evalField(attribute, ctx)));
      if (values.length === 0) return { Mean: 0, Min: 0, Max: 0, Sum: 0 };
      const sum = values.reduce((a, b) => a + b, 0);
      return {
        Mean: sum / values.length,
        Min: Math.min(...values),
        Max: Math.max(...values),
        Sum: sum,
      };
    }
    case 'sampleIndex': {
      const g = geometryIn();
      const value = get('Value');
      const index = Math.max(0, Math.floor(scalar('Index')));
      const contexts = pointContexts(g);
      const ctx = contexts[Math.min(index, Math.max(0, contexts.length - 1))];
      return { Value: ctx ? toNumber(evalField(value, ctx)) : 0 };
    }
    default:
      env.warnings.push(`Unknown geometry node type "${node.type}"`);
      return {};
  }
}
