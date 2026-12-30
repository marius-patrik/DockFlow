import type { BlenderRegisteredClass } from '../scene-types';
import {
  type Interpreter,
  isScriptClass,
  ScriptError,
  type ScriptRuntimeValue,
  scriptStr,
} from '../scripting-interpreter';
import { contextFacade } from './context-facade';
import { runScriptSource } from './run-script-source';
import type { ScriptRuntime } from './script-runtime';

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
