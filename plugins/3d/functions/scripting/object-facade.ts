import type { BlenderObject, BlenderScriptValue } from '../scene-types';
import { ScriptFacade, type ScriptRuntimeValue, toScriptValue } from '../scripting-interpreter';
import { asVec3 } from './as-vec3';
import { builtinValue } from './builtin-value';
import type { ScriptRuntime } from './script-runtime';
import { vectorFacade } from './vector-facade';

export function objectFacade(runtime: ScriptRuntime, object: BlenderObject): ScriptFacade {
  const props = () => {
    runtime.scripting.customProperties[object.id] ??= {};
    return runtime.scripting.customProperties[object.id] as Record<string, BlenderScriptValue>;
  };
  return new ScriptFacade(
    `Object ${object.name}`,
    (name) => {
      switch (name) {
        case 'name':
          return object.name;
        case 'type':
          return object.kind.toUpperCase();
        case 'location':
          return vectorFacade(
            () => [...object.transform.position] as [number, number, number],
            (value) => {
              object.transform.position = value;
            },
          );
        case 'rotation_euler':
          return vectorFacade(
            () => [...object.transform.rotation] as [number, number, number],
            (value) => {
              object.transform.rotation = value;
            },
          );
        case 'scale':
          return vectorFacade(
            () => [...object.transform.scale] as [number, number, number],
            (value) => {
              object.transform.scale = value;
            },
          );
        case 'hide_viewport':
          return !object.visible;
        case 'select_get':
          return builtinValue(() => runtime.selected.has(object.id));
        case 'select_set':
          return builtinValue((args) => {
            if (args[0] === false) runtime.selected.delete(object.id);
            else runtime.selected.add(object.id);
            return null;
          });
        case 'keys':
          return builtinValue(() => Object.keys(props()));
        default:
          return undefined;
      }
    },
    (name, value) => {
      if (name === 'name' && typeof value === 'string' && value) {
        object.name = value.slice(0, 200);
        return true;
      }
      if (name === 'hide_viewport') {
        object.visible = value !== true;
        return true;
      }
      if (name === 'location' || name === 'rotation_euler' || name === 'scale') {
        const vec = asVec3(value);
        if (!vec) return false;
        if (name === 'location') object.transform.position = vec;
        if (name === 'rotation_euler') object.transform.rotation = vec;
        if (name === 'scale') object.transform.scale = vec;
        return true;
      }
      return false;
    },
    {
      get: (key) => props()[key] as ScriptRuntimeValue | undefined,
      set: (key, value) => {
        const projected = toScriptValue(value);
        if (projected !== undefined) props()[key.slice(0, 100)] = projected;
      },
    },
  );
}
