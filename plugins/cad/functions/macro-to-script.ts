import type { CadCustomisation } from '../cad-types';

/** Recorded macro → replayable script text. */
export function macroToScript(customisation: CadCustomisation): string {
  return customisation.macro.map((step) => step.script).join('\n');
}
