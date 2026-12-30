import type { BlenderSceneDocument } from '../scene-types';
import {
  Environment,
  Interpreter,
  MATH_MODULE,
  type ScriptRuntimeValue,
} from '../scripting-interpreter';
import { bpyFacade } from './bpy-facade';
import { makeRuntime } from './make-runtime';
import { runScriptSource } from './run-script-source';

export function callScriptFunction(
  document: BlenderSceneDocument,
  textId: string,
  functionName: string,
  args: ScriptRuntimeValue[],
): ScriptRuntimeValue {
  const runtime = makeRuntime(document);
  const text = runtime.scripting.texts.find((entry) => entry.id === textId);
  if (!text) throw new Error('script text not found');
  const result = runScriptSource(runtime, text.source, text.id);
  const fn = result.env.lookup(functionName);
  if (!fn) throw new Error(`function ${functionName} not found in ${text.name}`);
  const env = new Environment();
  let interpreter: Interpreter;
  interpreter = new Interpreter(env, runtime.scripting.limits, {
    bpy: bpyFacade(runtime, () => interpreter),
    math: MATH_MODULE,
  });
  return interpreter.callValue(fn, args, {}, 0);
}
