/** Scripting & add-ons engine (slice 36, §18): pure, shared.
 * Text data-blocks, sandboxed `bpy`-facade execution, class/handler/
 * timer/keymap registry, add-on + extension management, templates,
 * API docs search, Node Wrangler core. Execution is server-side via
 * blender.scriptingOperator; the panel only renders state. */

export { consoleCompletions } from './scripting/console-completions';
export { evaluateDriverFunction } from './scripting/evaluate-driver-function';
export { findReplaceScript } from './scripting/find-replace-script';
export { fireScriptHandler } from './scripting/fire-script-handler';
export { highlightScript } from './scripting/highlight-script';
export { logScript } from './scripting/log-script';
export { nodeWrangler } from './scripting/node-wrangler';
export { normalizeScripting } from './scripting/normalize-scripting';
export { runAutoRunTexts } from './scripting/run-auto-run-texts';
export { runConsoleLine } from './scripting/run-console-line';
export { runScriptText } from './scripting/run-script-text';
export { scriptTemplate } from './scripting/script-template';
export { SCRIPTING_CATALOGUE } from './scripting/scripting-catalogue';
export { scriptingId } from './scripting/scripting-id';
export { scriptingReadout } from './scripting/scripting-readout';
export { searchAddons } from './scripting/search-addons';
export { searchApiDocs } from './scripting/search-api-docs';
export { tickScriptTimers } from './scripting/tick-script-timers';
export { validateManifest } from './scripting/validate-manifest';
