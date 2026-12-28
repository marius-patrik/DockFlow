/** Scripting & add-ons engine (slice 36, §18): pure, shared.
 * Text data-blocks, sandboxed `bpy`-facade execution, class/handler/
 * timer/keymap registry, add-on + extension management, templates,
 * API docs search, Node Wrangler core. Execution is server-side via
 * blender.scriptingOperator; the panel only renders state. */

/** Split into declaration parts under ./scripting/ so no single file is a god-file. */
export {
  SCRIPTING_CATALOGUE,
  scriptingId,
  bundledAddons,
  defaultScripting,
  normalizeScripting,
  logScript,
  scriptTemplate,
  API_DOCS,
  searchApiDocs,
  searchAddons,
  validateManifest,
} from './scripting/part-01';
export type { ApiDocEntry, ManifestResult, HighlightToken } from './scripting/part-01';
export { highlightScript, findReplaceScript } from './scripting/part-02';
export {
  runScriptText,
  runAutoRunTexts,
  runConsoleLine,
  consoleCompletions,
  fireScriptHandler,
  tickScriptTimers,
  evaluateDriverFunction,
  nodeWrangler,
} from './scripting/part-03';
export type { ScriptRunOutcome } from './scripting/part-03';
export { scriptingReadout } from './scripting/part-04';
