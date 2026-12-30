import type { BlenderScriptValue } from '../scene-types';
import {
  Environment,
  Interpreter,
  MATH_MODULE,
  type ScriptRuntimeValue,
  scriptBuiltins,
} from '../scripting-interpreter';
import { bpyFacade } from './bpy-facade';
import type { ScriptRuntime } from './script-runtime';

export function runScriptSource(
  runtime: ScriptRuntime,
  source: string,
  textId: string,
  seedVars: Record<string, BlenderScriptValue> = {},
  seedBpy = false,
): { output: string[]; value: ScriptRuntimeValue; env: Environment; steps: number } {
  const env = new Environment();
  let interpreter: Interpreter;
  const bpy = bpyFacade(runtime, () => interpreter);
  interpreter = new Interpreter(env, runtime.scripting.limits, {
    bpy,
    math: MATH_MODULE,
  });
  if (seedBpy) {
    env.define('bpy', bpy);
    env.define('math', MATH_MODULE);
  }
  for (const [name, value] of Object.entries(scriptBuiltins(() => interpreter)))
    env.define(name, value);
  for (const [name, value] of Object.entries(seedVars))
    env.define(name, value as ScriptRuntimeValue);
  const previousText = runtime.currentTextId;
  runtime.currentTextId = textId;
  runtime.depth++;
  try {
    const result = interpreter.run(source);
    return { ...result, env };
  } finally {
    runtime.currentTextId = previousText;
    runtime.depth--;
  }
}
