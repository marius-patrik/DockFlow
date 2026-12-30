import type { BlenderSceneDocument } from '../scene-types';
import { normalizeScripting } from './normalize-scripting';
import { runScriptText } from './run-script-text';

/** Auto-run gate: only trusted texts run on load, and only when the
 * master auto-run switch is on. Returns names that ran. */
export function runAutoRunTexts(document: BlenderSceneDocument): string[] {
  const scripting = normalizeScripting(document);
  if (!scripting.trust.autoRunEnabled || !scripting.trust.runOnLoad) return [];
  const ran: string[] = [];
  for (const text of scripting.texts)
    if (text.autoRun && text.trusted && scripting.trust.trustedTextIds.includes(text.id)) {
      runScriptText(document, text.id);
      ran.push(text.name);
    }
  return ran;
}
