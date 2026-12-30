import type { BlenderSceneDocument, BlenderScriptValue } from '../scene-types';
import { scriptRepr, toScriptValue } from '../scripting-interpreter';
import { logScript } from './log-script';
import { makeRuntime } from './make-runtime';
import { runScriptSource } from './run-script-source';
import type { ScriptRunOutcome } from './script-run-outcome';

/** Console: statement or expression, JSON-safe namespace persists. */
export function runConsoleLine(
  document: BlenderSceneDocument,
  source: string,
): ScriptRunOutcome & { value: string } {
  const runtime = makeRuntime(document);
  runtime.scripting.consoleHistory = [...runtime.scripting.consoleHistory.slice(-199), source];
  try {
    const result = runScriptSource(runtime, source, '', runtime.scripting.consoleVars, true);
    const vars: Record<string, BlenderScriptValue> = {};
    for (const [name, value] of result.env.vars) {
      if (name.startsWith('__')) continue;
      const projected = toScriptValue(value);
      if (projected !== undefined) vars[name] = projected;
    }
    runtime.scripting.consoleVars = vars;
    const valueText = result.value === null ? '' : scriptRepr(result.value);
    for (const line of result.output) logScript(runtime.scripting, 'info', line);
    if (valueText) logScript(runtime.scripting, 'info', valueText);
    return { output: result.output, error: '', steps: result.steps, value: valueText };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'console failed';
    logScript(runtime.scripting, 'error', message);
    return { output: [], error: message, steps: 0, value: '' };
  }
}
