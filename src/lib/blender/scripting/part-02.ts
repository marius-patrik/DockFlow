/** Part 2 of 4 — split from ../scripting.ts; entry re-exports all parts. */
import type {
  BlenderObject,
  BlenderRegisteredClass,
  BlenderSceneDocument,
  BlenderScripting,
  BlenderScriptProperty,
  BlenderScriptValue,
} from '../scene-types';
import {
  type Interpreter,
  isScriptClass,
  ScriptError,
  ScriptFacade,
  type ScriptRuntimeValue,
  scriptStr,
  toScriptValue,
} from '../scripting-interpreter';
import type { HighlightToken } from './part-01';
import { scriptingId } from './part-01';
import { runScriptSource } from './part-03';

export const KEYWORDS = new Set([
  'import',
  'from',
  'def',
  'class',
  'return',
  'if',
  'elif',
  'else',
  'for',
  'while',
  'in',
  'and',
  'or',
  'not',
  'True',
  'False',
  'None',
  'pass',
  'break',
  'continue',
  'lambda',
  'as',
  'with',
  'try',
  'except',
  'finally',
  'raise',
  'global',
]);

export function highlightScript(source: string): HighlightToken[] {
  const tokens: HighlightToken[] = [];
  const pattern =
    /(#[^\n]*)|(f?"(?:[^"\\]|\\.)*"|f?'(?:[^'\\]|\\.)*')|(\b\d+(?:\.\d+)?\b)|([A-Za-z_][A-Za-z0-9_]*)|(\s+|.)/g;
  for (let match = pattern.exec(source); match; match = pattern.exec(source)) {
    const [, comment, string, number, name] = match;
    tokens.push({
      text: match[0],
      kind: comment
        ? 'comment'
        : string
          ? 'string'
          : number
            ? 'number'
            : name
              ? KEYWORDS.has(name)
                ? 'keyword'
                : 'name'
              : 'plain',
    });
  }
  return tokens;
}

export function findReplaceScript(
  source: string,
  find: string,
  replace: string,
): { source: string; count: number } {
  if (!find) return { source, count: 0 };
  const parts = source.split(find);
  return { source: parts.join(replace), count: parts.length - 1 };
}

export interface ScriptRuntime {
  document: BlenderSceneDocument;
  scripting: BlenderScripting;
  selected: Set<string>;
  activeId: string;
  mode: string;
  currentTextId: string;
  depth: number;
  closures: Map<string, ScriptRuntimeValue>;
}

export const builtinValue = (
  fn: (
    args: ScriptRuntimeValue[],
    kwargs: Record<string, ScriptRuntimeValue>,
  ) => ScriptRuntimeValue,
): ScriptRuntimeValue => ({ __builtin: fn });

export function asVec3(value: ScriptRuntimeValue | undefined): [number, number, number] | null {
  if (value instanceof ScriptFacade) {
    const items = value.get('__items__');
    if (Array.isArray(items)) return asVec3(items);
    return null;
  }
  if (!Array.isArray(value)) return null;
  const nums = value.map((entry) => (typeof entry === 'number' ? entry : Number.NaN));
  if (nums.some((entry) => !Number.isFinite(entry))) return null;
  return [nums[0] ?? 0, nums[1] ?? 0, nums[2] ?? 0];
}

export function vectorFacade(
  read: () => [number, number, number],
  write: (value: [number, number, number]) => void,
): ScriptFacade {
  return new ScriptFacade(
    `Vector (${read().join(', ')})`,
    (name) => {
      const vec = read();
      if (name === '__items__') return [...vec];
      if (name === 'x') return vec[0];
      if (name === 'y') return vec[1];
      if (name === 'z') return vec[2];
      if (name === 'length') return Math.hypot(...vec);
      return undefined;
    },
    (name, value) => {
      const vec = read();
      const index = name === 'x' ? 0 : name === 'y' ? 1 : name === 'z' ? 2 : -1;
      if (index < 0 || typeof value !== 'number') return false;
      const next: [number, number, number] = [...vec];
      (next as number[])[index] = value;
      write(next);
      return true;
    },
    {
      get: (key) => read()[Number(key)],
      set: (key, value) => {
        const vec = read();
        const index = Number(key);
        if (index >= 0 && index < 3 && typeof value === 'number') {
          const next: [number, number, number] = [...vec];
          (next as number[])[index] = value;
          write(next);
        }
      },
    },
  );
}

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

export function collectionFacade(
  label: string,
  items: () => { name: string; value: ScriptRuntimeValue }[],
): ScriptFacade {
  return new ScriptFacade(
    label,
    (name) => {
      if (name === '__items__') return items().map((item) => item.value);
      if (name === 'keys') return builtinValue(() => items().map((item) => item.name));
      if (name === 'get')
        return builtinValue((args) => {
          const found = items().find((item) => item.name === scriptStr(args[0] ?? ''));
          return found?.value ?? args[1] ?? null;
        });
      return undefined;
    },
    undefined,
    {
      get: (key) => {
        const numeric = Number(key);
        if (Number.isInteger(numeric) && String(numeric) === key)
          return items()[numeric < 0 ? items().length + numeric : numeric]?.value;
        return items().find((item) => item.name === key)?.value;
      },
      set: () => {},
    },
  );
}

export function uniqueObjectName(document: BlenderSceneDocument, base: string): string {
  if (!document.objects.some((object) => object.name === base)) return base;
  for (let i = 1; i < 10000; i++) {
    const candidate = `${base}.${String(i).padStart(3, '0')}`;
    if (!document.objects.some((object) => object.name === candidate)) return candidate;
  }
  return `${base}.${Date.now()}`;
}

export function addPrimitive(
  runtime: ScriptRuntime,
  primitive: BlenderObject['primitive'],
  label: string,
  kwargs: Record<string, ScriptRuntimeValue>,
): ScriptRuntimeValue {
  const location = asVec3(kwargs.location) ?? [0, 0, 0];
  const scale = asVec3(kwargs.scale) ?? [1, 1, 1];
  const radius = typeof kwargs.radius === 'number' ? kwargs.radius : null;
  const object: BlenderObject = {
    id: scriptingId('object'),
    name: uniqueObjectName(runtime.document, label),
    kind: 'primitive',
    primitive,
    transform: {
      position: location,
      rotation: asVec3(kwargs.rotation) ?? [0, 0, 0],
      scale: radius ? [radius, radius, radius] : scale,
    },
    color: '#8a8f98',
    visible: true,
  };
  runtime.document.objects.push(object);
  runtime.selected = new Set([object.id]);
  runtime.activeId = object.id;
  return objectFacade(runtime, object);
}

export function propertyDefinition(type: BlenderScriptProperty['type']) {
  return builtinValue((_args, kwargs) => {
    const items = Array.isArray(kwargs.items)
      ? kwargs.items.map((item) =>
          Array.isArray(item) ? scriptStr(item[0] ?? '') : scriptStr(item),
        )
      : [];
    const fallback: BlenderScriptValue =
      type === 'bool' ? false : type === 'string' || type === 'enum' ? (items[0] ?? '') : 0;
    const projected = toScriptValue(kwargs.default ?? fallback);
    return {
      __prop: type,
      name: scriptStr(kwargs.name ?? ''),
      default: projected ?? fallback,
      min: typeof kwargs.min === 'number' ? kwargs.min : -1e9,
      max: typeof kwargs.max === 'number' ? kwargs.max : 1e9,
      items,
    };
  });
}

export function registerClassValue(runtime: ScriptRuntime, value: ScriptRuntimeValue): string {
  if (!isScriptClass(value)) throw new ScriptError('register_class expects a class', 0);
  const members = value.__class.members;
  const idname = scriptStr(members.bl_idname ?? value.__class.name);
  const kind: BlenderRegisteredClass['kind'] = idname.includes('_PT_')
    ? 'panel'
    : idname.includes('_MT_')
      ? 'menu'
      : idname.includes('_UL_')
        ? 'uiList'
        : idname.includes('_GGT_')
          ? 'gizmoGroup'
          : members.execute
            ? 'operator'
            : 'propertyGroup';
  const properties: BlenderScriptProperty[] = [];
  for (const [name, member] of Object.entries(members)) {
    if (
      typeof member === 'object' &&
      member !== null &&
      !Array.isArray(member) &&
      '__prop' in member
    ) {
      const record = member as Record<string, ScriptRuntimeValue>;
      properties.push({
        name,
        type: scriptStr(record.__prop!) as BlenderScriptProperty['type'],
        defaultValue: (record.default ?? null) as BlenderScriptValue,
        min: typeof record.min === 'number' ? record.min : -1e9,
        max: typeof record.max === 'number' ? record.max : 1e9,
        items: Array.isArray(record.items) ? record.items.map((item) => scriptStr(item)) : [],
      });
    }
  }
  const entry: BlenderRegisteredClass = {
    id: scriptingId('class'),
    kind,
    name: idname,
    label: scriptStr(members.bl_label ?? value.__class.name),
    region: scriptStr(members.bl_region_type ?? 'WINDOW'),
    properties,
    poll: members.poll ? 'defined' : '',
    sourceTextId: runtime.currentTextId,
  };
  runtime.scripting.registered = [
    ...runtime.scripting.registered.filter((existing) => existing.name !== idname),
    entry,
  ];
  runtime.closures.set(idname, value);
  return idname;
}

export function contextFacade(runtime: ScriptRuntime): ScriptFacade {
  const scene = new ScriptFacade(
    'Scene',
    (name) => {
      const animation = runtime.document.animation;
      switch (name) {
        case 'frame_current':
          return runtime.document.sequencer?.currentFrame ?? runtime.scripting.frameCurrent;
        case 'frame_start':
          return animation?.frameStart ?? 1;
        case 'frame_end':
          return animation?.frameEnd ?? 250;
        case 'name':
          return 'Scene';
        default:
          return undefined;
      }
    },
    (name, value) => {
      if (typeof value !== 'number') return false;
      if (name === 'frame_current') {
        runtime.scripting.frameCurrent = Math.round(value);
        if (runtime.document.sequencer) runtime.document.sequencer.currentFrame = Math.round(value);
        return true;
      }
      if (name === 'frame_start' && runtime.document.animation) {
        runtime.document.animation.frameStart = Math.round(value);
        return true;
      }
      if (name === 'frame_end' && runtime.document.animation) {
        runtime.document.animation.frameEnd = Math.round(value);
        return true;
      }
      return false;
    },
  );
  const keymaps = new ScriptFacade('KeyMaps', (name) => {
    if (name !== 'new') return undefined;
    return builtinValue((_args, kwargs) => {
      const keymap = {
        id: scriptingId('keymap'),
        name: scriptStr(kwargs.name ?? '3D View'),
        spaceType: scriptStr(kwargs.space_type ?? 'VIEW_3D'),
        bindings: [] as { type: string; value: string; operator: string }[],
      };
      runtime.scripting.keymaps.push(keymap);
      return new ScriptFacade('KeyMap', (inner) => {
        if (inner === 'name') return keymap.name;
        if (inner !== 'keymap_items') return undefined;
        return new ScriptFacade('KeyMapItems', (method) => {
          if (method !== 'new') return undefined;
          return builtinValue((args, itemKwargs) => {
            const binding = {
              type: scriptStr(itemKwargs.type ?? 'A'),
              value: scriptStr(itemKwargs.value ?? 'PRESS'),
              operator: scriptStr(args[0] ?? ''),
            };
            keymap.bindings.push(binding);
            return { type: binding.type, value: binding.value, idname: binding.operator };
          });
        });
      });
    });
  });
  const windowManager = new ScriptFacade('WindowManager', (name) =>
    name === 'keyconfigs'
      ? new ScriptFacade('KeyConfigs', (inner) =>
          inner === 'addon'
            ? new ScriptFacade('KeyConfig', (deep) => (deep === 'keymaps' ? keymaps : undefined))
            : undefined,
        )
      : undefined,
  );
  return new ScriptFacade('Context', (name) => {
    switch (name) {
      case 'scene':
        return scene;
      case 'mode':
        return runtime.mode;
      case 'active_object': {
        const object = runtime.document.objects.find((entry) => entry.id === runtime.activeId);
        return object ? objectFacade(runtime, object) : null;
      }
      case 'selected_objects':
        return runtime.document.objects
          .filter((object) => runtime.selected.has(object.id))
          .map((object) => objectFacade(runtime, object));
      case 'window_manager':
        return windowManager;
      default:
        return undefined;
    }
  });
}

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

export function callRegisteredOperator(
  runtime: ScriptRuntime,
  interpreter: () => Interpreter,
  registered: BlenderRegisteredClass,
  kwargs: Record<string, ScriptRuntimeValue>,
): ScriptRuntimeValue {
  let classValue = runtime.closures.get(registered.name);
  if (!classValue && registered.sourceTextId && runtime.depth < 4) {
    const text = runtime.scripting.texts.find((entry) => entry.id === registered.sourceTextId);
    if (text) {
      const nested = runScriptSource(runtime, text.source, text.id);
      for (const value of nested.env.vars.values())
        if (isScriptClass(value))
          if (scriptStr(value.__class.members.bl_idname ?? '') === registered.name)
            classValue = value;
    }
  }
  if (!classValue || !isScriptClass(classValue))
    throw new ScriptError(`operator ${registered.name} is not loaded; run its text first`, 0);
  const instance: Record<string, ScriptRuntimeValue> = { ...classValue.__class.members };
  for (const property of registered.properties)
    instance[property.name] =
      kwargs[property.name] ?? (property.defaultValue as ScriptRuntimeValue);
  const execute = instance.execute;
  if (!execute) throw new ScriptError(`operator ${registered.name} has no execute()`, 0);
  return interpreter().callValue(execute, [instance, contextFacade(runtime)], {}, 0);
}
