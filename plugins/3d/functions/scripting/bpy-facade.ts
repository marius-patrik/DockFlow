import type { BlenderScriptProperty } from '../scene-types';
import {
  type Interpreter,
  isScriptClass,
  isScriptClosure,
  ScriptError,
  ScriptFacade,
  type ScriptRuntimeValue,
  scriptStr,
} from '../scripting-interpreter';
import { builtinValue } from './builtin-value';
import { clamp } from './clamp';
import { collectionFacade } from './collection-facade';
import { contextFacade } from './context-facade';
import { objectFacade } from './object-facade';
import { opsFacade } from './ops-facade';
import { propertyDefinition } from './property-definition';
import { registerClassValue } from './register-class-value';
import type { ScriptRuntime } from './script-runtime';
import { scriptingId } from './scripting-id';

export function bpyFacade(runtime: ScriptRuntime, interpreter: () => Interpreter): ScriptFacade {
  const data = new ScriptFacade('BlendData', (name) => {
    switch (name) {
      case 'objects':
        return collectionFacade('Objects', () =>
          runtime.document.objects.map((object) => ({
            name: object.name,
            value: objectFacade(runtime, object),
          })),
        );
      case 'materials':
        return collectionFacade('Materials', () =>
          (runtime.document.materials ?? []).map((material) => ({
            name: material.name,
            value: { name: material.name, use_nodes: material.useNodes },
          })),
        );
      case 'texts':
        return collectionFacade('Texts', () =>
          runtime.scripting.texts.map((text) => ({
            name: text.name,
            value: { name: text.name, source: text.source },
          })),
        );
      case 'filepath':
        return '';
      default:
        return undefined;
    }
  });
  const typeNames = [
    'Operator',
    'Panel',
    'Menu',
    'UIList',
    'PropertyGroup',
    'GizmoGroup',
    'Node',
    'AddonPreferences',
  ];
  const types = new ScriptFacade('Types', (name) =>
    typeNames.includes(name) ? { __class: { name, members: {} } } : undefined,
  );
  const props = new ScriptFacade('Props', (name) => {
    const map: Record<string, BlenderScriptProperty['type']> = {
      FloatProperty: 'float',
      IntProperty: 'int',
      BoolProperty: 'bool',
      StringProperty: 'string',
      EnumProperty: 'enum',
      FloatVectorProperty: 'floatVector',
      FloatVectorColorProperty: 'color',
    };
    const type = map[name];
    return type ? propertyDefinition(type) : undefined;
  });
  const utils = new ScriptFacade('Utils', (name) => {
    if (name === 'register_class')
      return builtinValue((args) => registerClassValue(runtime, args[0] as ScriptRuntimeValue));
    if (name === 'unregister_class')
      return builtinValue((args) => {
        const value = args[0] as ScriptRuntimeValue;
        const idname = isScriptClass(value)
          ? scriptStr(value.__class.members.bl_idname ?? value.__class.name)
          : scriptStr(value);
        runtime.scripting.registered = runtime.scripting.registered.filter(
          (entry) => entry.name !== idname,
        );
        runtime.closures.delete(idname);
        return null;
      });
    if (name === 'user_resource')
      return builtinValue(
        (args) => `dockflow://user/${scriptStr(args[0] ?? 'scripts').toLowerCase()}`,
      );
    if (name === 'previews')
      return new ScriptFacade('Previews', (inner) =>
        inner === 'new' ? builtinValue(() => ({ previews: [] })) : undefined,
      );
    return undefined;
  });
  const handlers = new ScriptFacade('Handlers', (name) => {
    const event = name.replace(/_([a-z])/g, (_m, ch: string) => ch.toUpperCase());
    return new ScriptFacade(`HandlerList.${name}`, (method) => {
      if (method === 'append')
        return builtinValue((args) => {
          const fn = args[0] as ScriptRuntimeValue;
          const functionName = isScriptClosure(fn) ? fn.__closure.name : '';
          if (!functionName) throw new ScriptError('handler must be a script function', 0);
          runtime.scripting.handlers = [
            ...runtime.scripting.handlers.filter(
              (handler) => !(handler.event === event && handler.functionName === functionName),
            ),
            {
              id: scriptingId('handler'),
              event,
              textId: runtime.currentTextId,
              functionName,
              persistent: false,
            },
          ];
          return null;
        });
      if (method === 'remove')
        return builtinValue((args) => {
          const fn = args[0] as ScriptRuntimeValue;
          const functionName = isScriptClosure(fn) ? fn.__closure.name : '';
          runtime.scripting.handlers = runtime.scripting.handlers.filter(
            (handler) => !(handler.event === event && handler.functionName === functionName),
          );
          return null;
        });
      return undefined;
    });
  });
  const app = new ScriptFacade('App', (name) => {
    switch (name) {
      case 'version':
        return [4, 2, 0];
      case 'version_string':
        return '4.2.0-dockflow';
      case 'handlers':
        return handlers;
      case 'timers':
        return new ScriptFacade('Timers', (method) => {
          if (method !== 'register') return undefined;
          return builtinValue((args, kwargs) => {
            const fn = args[0] as ScriptRuntimeValue;
            const functionName = isScriptClosure(fn) ? fn.__closure.name : '';
            if (!functionName) throw new ScriptError('timer must be a script function', 0);
            const interval = typeof kwargs.first_interval === 'number' ? kwargs.first_interval : 1;
            runtime.scripting.timers = runtime.scripting.timers.filter(
              (timer) =>
                !(timer.textId === runtime.currentTextId && timer.functionName === functionName),
            );
            runtime.scripting.timers.push({
              id: scriptingId('timer'),
              textId: runtime.currentTextId,
              functionName,
              intervalSeconds: clamp(interval, 0.01, 86400),
              nextRunAt: Date.now() + interval * 1000,
              repeat: kwargs.persistent === true,
            });
            return null;
          });
        });
      case 'driver_namespace':
        return new ScriptFacade(
          'DriverNamespace',
          (key) => {
            const found = runtime.scripting.driverFunctions.find((entry) => entry.name === key);
            return found ? found.expression : undefined;
          },
          undefined,
          {
            get: (key) =>
              runtime.scripting.driverFunctions.find((entry) => entry.name === key)?.expression,
            set: (key, value) => {
              const functionName = isScriptClosure(value) ? value.__closure.name : '';
              const expression = functionName
                ? `__script__:${runtime.currentTextId}:${functionName}`
                : scriptStr(value);
              runtime.scripting.driverFunctions = [
                ...runtime.scripting.driverFunctions.filter((entry) => entry.name !== key),
                { name: key.slice(0, 100), expression },
              ];
            },
          },
        );
      default:
        return undefined;
    }
  });
  const path = new ScriptFacade('Path', (name) => {
    if (name === 'abspath')
      return builtinValue((args) => scriptStr(args[0] ?? '').replace(/^\/\//, 'dockflow://scene/'));
    if (name === 'basename')
      return builtinValue(
        (args) =>
          scriptStr(args[0] ?? '')
            .split('/')
            .pop() ?? '',
      );
    if (name === 'relpath')
      return builtinValue(
        (args) => `//${scriptStr(args[0] ?? '').replace(/^dockflow:\/\/scene\//, '')}`,
      );
    return undefined;
  });
  return new ScriptFacade('bpy', (name) => {
    switch (name) {
      case 'data':
        return data;
      case 'context':
        return contextFacade(runtime);
      case 'ops':
        return opsFacade(runtime, interpreter);
      case 'types':
        return types;
      case 'props':
        return props;
      case 'utils':
        return utils;
      case 'app':
        return app;
      case 'path':
        return path;
      default:
        return undefined;
    }
  });
}
