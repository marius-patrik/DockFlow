import type { BlenderObject } from '../scene-types';
import {
  type Interpreter,
  ScriptError,
  ScriptFacade,
  type ScriptRuntimeValue,
} from '../scripting-interpreter';
import { addPrimitive } from './add-primitive';
import { asVec3 } from './as-vec3';
import { builtinValue } from './builtin-value';
import { callRegisteredOperator } from './call-registered-operator';
import type { ScriptRuntime } from './script-runtime';
import { scriptingId } from './scripting-id';
import { uniqueObjectName } from './unique-object-name';

export function opsFacade(runtime: ScriptRuntime, interpreter: () => Interpreter): ScriptFacade {
  const known: Record<
    string,
    Record<string, (kwargs: Record<string, ScriptRuntimeValue>) => ScriptRuntimeValue>
  > = {
    mesh: {
      primitive_cube_add: (kwargs) => addPrimitive(runtime, 'cube', 'Cube', kwargs),
      primitive_uv_sphere_add: (kwargs) => addPrimitive(runtime, 'sphere', 'Sphere', kwargs),
      primitive_cylinder_add: (kwargs) => addPrimitive(runtime, 'cylinder', 'Cylinder', kwargs),
      primitive_cone_add: (kwargs) => addPrimitive(runtime, 'cone', 'Cone', kwargs),
      primitive_plane_add: (kwargs) => addPrimitive(runtime, 'plane', 'Plane', kwargs),
      primitive_torus_add: (kwargs) => addPrimitive(runtime, 'torus', 'Torus', kwargs),
    },
    object: {
      delete: () => {
        const before = runtime.document.objects.length;
        runtime.document.objects = runtime.document.objects.filter(
          (object) => !runtime.selected.has(object.id),
        );
        runtime.selected.clear();
        return { deleted: before - runtime.document.objects.length };
      },
      select_all: (kwargs) => {
        runtime.selected =
          kwargs.action === 'DESELECT'
            ? new Set()
            : new Set(runtime.document.objects.map((object) => object.id));
        return { selected: runtime.selected.size };
      },
      duplicate: () => {
        const copies: BlenderObject[] = [];
        for (const object of runtime.document.objects.filter((entry) =>
          runtime.selected.has(entry.id),
        )) {
          const copy = structuredClone(object);
          copy.id = scriptingId('object');
          copy.name = uniqueObjectName(runtime.document, object.name);
          copies.push(copy);
        }
        runtime.document.objects.push(...copies);
        runtime.selected = new Set(copies.map((copy) => copy.id));
        return { duplicated: copies.length };
      },
    },
    transform: {
      translate: (kwargs) => {
        const delta = asVec3(kwargs.value) ?? [0, 0, 0];
        for (const object of runtime.document.objects)
          if (runtime.selected.has(object.id))
            object.transform.position = object.transform.position.map(
              (value, axis) => value + (delta[axis] ?? 0),
            ) as [number, number, number];
        return { translated: runtime.selected.size };
      },
    },
  };
  return new ScriptFacade(
    'Ops',
    (category) =>
      new ScriptFacade(`Ops.${category}`, (name) =>
        builtinValue((_args, kwargs) => {
          const handler = known[category]?.[name];
          if (handler) return handler(kwargs);
          const idname = `${category}.${name}`;
          const registered = runtime.scripting.registered.find(
            (entry) => entry.name === idname && entry.kind === 'operator',
          );
          if (!registered) throw new ScriptError(`unknown operator bpy.ops.${idname}`, 0);
          return callRegisteredOperator(runtime, interpreter, registered, kwargs);
        }),
      ),
  );
}
