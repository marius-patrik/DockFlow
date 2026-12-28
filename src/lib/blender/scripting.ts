/** Scripting & add-ons engine (slice 36, §18): pure, shared.
 * Text data-blocks, sandboxed `bpy`-facade execution, class/handler/
 * timer/keymap registry, add-on + extension management, templates,
 * API docs search, Node Wrangler core. Execution is server-side via
 * blender.scriptingOperator; the panel only renders state. */

export type { ApiDocEntry, HighlightToken, ManifestResult } from './scripting/part-01';
/** Split into declaration parts under ./scripting/ so no single file is a god-file. */
export {
  API_DOCS,
  bundledAddons,
  defaultScripting,
  logScript,
  normalizeScripting,
  SCRIPTING_CATALOGUE,
  scriptingId,
  scriptTemplate,
  searchAddons,
  searchApiDocs,
  validateManifest,
} from './scripting/part-01';
export { findReplaceScript, highlightScript } from './scripting/part-02';
export type { ScriptRunOutcome } from './scripting/part-03';
export {
  consoleCompletions,
  evaluateDriverFunction,
  fireScriptHandler,
  nodeWrangler,
  runAutoRunTexts,
  runConsoleLine,
  runScriptText,
  tickScriptTimers,
} from './scripting/part-03';
export { scriptingReadout } from './scripting/part-04';
