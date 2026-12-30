import type { BlenderSceneDocument } from '../scene-types';
import { logScript } from './log-script';
import { makeRuntime } from './make-runtime';
import { runScriptSource } from './run-script-source';
import type { ScriptRunOutcome } from './script-run-outcome';
import { scriptingId } from './scripting-id';

/** Run a text data-block server-side; manual runs are always allowed,
 * auto-run on load is gated by trust (see runAutoRunTexts). */
export function runScriptText(
  document: BlenderSceneDocument,
  textId: string,
  headless = false,
): ScriptRunOutcome {
  const runtime = makeRuntime(document);
  const text = runtime.scripting.texts.find((entry) => entry.id === textId);
  if (!text) throw new Error('script text not found');
  const startedAt = Date.now();
  try {
    const result = runScriptSource(runtime, text.source, text.id);
    text.registered = runtime.scripting.registered.some((entry) => entry.sourceTextId === text.id);
    for (const line of result.output) logScript(runtime.scripting, 'info', line);
    logScript(runtime.scripting, 'info', `ran ${text.name} (${result.steps} steps)`);
    if (headless)
      runtime.scripting.jobs = [
        ...runtime.scripting.jobs.slice(-99),
        {
          id: scriptingId('job'),
          textId: text.id,
          status: 'done',
          startedAt,
          finishedAt: Date.now(),
          log: result.output,
          error: '',
        },
      ];
    return { output: result.output, error: '', steps: result.steps };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'script failed';
    logScript(runtime.scripting, 'error', `${text.name}: ${message}`);
    if (headless)
      runtime.scripting.jobs = [
        ...runtime.scripting.jobs.slice(-99),
        {
          id: scriptingId('job'),
          textId: text.id,
          status: 'error',
          startedAt,
          finishedAt: Date.now(),
          log: [],
          error: message,
        },
      ];
    return { output: [], error: message, steps: 0 };
  }
}
