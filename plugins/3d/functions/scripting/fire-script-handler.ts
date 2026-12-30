import type { BlenderSceneDocument } from '../scene-types';
import type { ScriptRuntimeValue } from '../scripting-interpreter';
import { callScriptFunction } from './call-script-function';
import { contextFacade } from './context-facade';
import { logScript } from './log-script';
import { makeRuntime } from './make-runtime';
import { normalizeScripting } from './normalize-scripting';
import { runAutoRunTexts } from './run-auto-run-texts';

export function fireScriptHandler(document: BlenderSceneDocument, event: string): string[] {
  const scripting = normalizeScripting(document);
  if (event === 'loadPost') runAutoRunTexts(document);
  const fired: string[] = [];
  for (const handler of scripting.handlers.filter((entry) => entry.event === event)) {
    try {
      const runtime = makeRuntime(document);
      callScriptFunction(document, handler.textId, handler.functionName, [
        contextFacade(runtime).get('scene') as ScriptRuntimeValue,
      ]);
      fired.push(handler.functionName);
      logScript(scripting, 'info', `handler ${event}: ${handler.functionName}`);
    } catch (error) {
      logScript(
        scripting,
        'error',
        `handler ${event} ${handler.functionName}: ${error instanceof Error ? error.message : 'failed'}`,
      );
    }
  }
  return fired;
}
