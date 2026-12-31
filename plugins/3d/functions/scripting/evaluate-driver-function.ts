import type { BlenderSceneDocument } from '../scene-types';
import { callScriptFunction } from './call-script-function';
import { makeRuntime } from './make-runtime';
import { normalizeScripting } from './normalize-scripting';
import { runScriptSource } from './run-script-source';

export function evaluateDriverFunction(
  document: BlenderSceneDocument,
  name: string,
  variables: Record<string, number>,
): number {
  const scripting = normalizeScripting(document);
  const entry = scripting.driverFunctions.find((candidate) => candidate.name === name);
  if (!entry) throw new Error(`driver function ${name} not found`);
  const scriptMatch = /^__script__:([^:]+):(.+)$/.exec(entry.expression);
  if (scriptMatch) {
    const args = Object.values(variables);
    const value = callScriptFunction(
      document,
      scriptMatch[1] as string,
      scriptMatch[2] as string,
      args,
    );
    if (typeof value !== 'number') throw new Error('driver function did not return a number');
    return value;
  }
  const runtime = makeRuntime(document);
  const result = runScriptSource(runtime, entry.expression, '', variables);
  if (typeof result.value !== 'number')
    throw new Error('driver expression did not evaluate to a number');
  return result.value;
}
