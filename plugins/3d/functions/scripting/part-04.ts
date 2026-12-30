import type { BlenderSceneDocument } from '../scene-types';
import { consoleCompletions } from './console-completions';
import { normalizeScripting } from './normalize-scripting';
import { searchApiDocs } from './search-api-docs';

export function scriptingReadout(document: BlenderSceneDocument, query = '') {
  const scripting = normalizeScripting(document);
  return {
    textCount: scripting.texts.length,
    registeredCount: scripting.registered.length,
    registered: scripting.registered.map((entry) => ({
      name: entry.name,
      kind: entry.kind,
      label: entry.label,
      properties: entry.properties.map((property) => property.name),
    })),
    handlerCount: scripting.handlers.length,
    timerCount: scripting.timers.length,
    keymapCount: scripting.keymaps.length,
    addonCount: scripting.addons.length,
    enabledAddons: scripting.addons.filter((addon) => addon.enabled).map((addon) => addon.id),
    driverFunctions: scripting.driverFunctions.map((entry) => entry.name),
    consoleNames: Object.keys(scripting.consoleVars),
    completions: consoleCompletions(document, query),
    apiDocs: searchApiDocs(query).slice(0, 12),
    autoRunBlocked: scripting.texts
      .filter((text) => text.autoRun && !(scripting.trust.autoRunEnabled && text.trusted))
      .map((text) => text.name),
    limits: scripting.limits,
    jobCount: scripting.jobs.length,
    logTail: scripting.infoLog.slice(-12),
  };
}
