import type { BlenderSceneDocument } from '../scene-types';
import { callScriptFunction } from './call-script-function';
import { clamp } from './clamp';
import { logScript } from './log-script';
import { normalizeScripting } from './normalize-scripting';

export function tickScriptTimers(document: BlenderSceneDocument, now = Date.now()): string[] {
  const scripting = normalizeScripting(document);
  const fired: string[] = [];
  for (const timer of [...scripting.timers]) {
    if (timer.nextRunAt === 0 || timer.nextRunAt > now) continue;
    try {
      const returned = callScriptFunction(document, timer.textId, timer.functionName, []);
      fired.push(timer.functionName);
      if (typeof returned === 'number' && returned > 0) {
        timer.intervalSeconds = clamp(returned, 0.01, 86400);
        timer.nextRunAt = now + returned * 1000;
        timer.repeat = true;
      } else if (timer.repeat) timer.nextRunAt = now + timer.intervalSeconds * 1000;
      else scripting.timers = scripting.timers.filter((entry) => entry.id !== timer.id);
    } catch (error) {
      logScript(
        scripting,
        'error',
        `timer ${timer.functionName}: ${error instanceof Error ? error.message : 'failed'}`,
      );
      scripting.timers = scripting.timers.filter((entry) => entry.id !== timer.id);
    }
  }
  return fired;
}
