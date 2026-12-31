import type { BlenderSceneDocument } from './scene-types';
import {
  evaluateDriverFunction,
  findReplaceScript,
  fireScriptHandler,
  logScript,
  nodeWrangler,
  normalizeScripting,
  runConsoleLine,
  runScriptText,
  type SCRIPTING_CATALOGUE,
  scriptingId,
  scriptTemplate,
  tickScriptTimers,
  validateManifest,
} from './scripting';

/** Scripting operators (slice 36, §18): every panel/MCP edit routes
 * through here so the server stays authoritative. */
export interface ScriptingOperatorInput {
  operator: (typeof SCRIPTING_CATALOGUE.operators)[number];
  textId?: string | undefined;
  name?: string | undefined;
  source?: string | undefined;
  template?: string | undefined;
  find?: string | undefined;
  replace?: string | undefined;
  addonId?: string | undefined;
  manifest?: string | undefined;
  event?: string | undefined;
  nodeOp?: string | undefined;
  nodeId?: string | undefined;
  expression?: string | undefined;
  value?: number | undefined;
}

export interface ScriptingOperatorResult {
  message: string;
  output: string[];
}

export function applyScriptingOperator(
  document: BlenderSceneDocument,
  input: ScriptingOperatorInput,
): ScriptingOperatorResult {
  const scripting = normalizeScripting(document);
  const text = () => {
    const found =
      scripting.texts.find((entry) => entry.id === input.textId) ??
      scripting.texts.find((entry) => entry.id === scripting.activeTextId);
    if (!found) throw new Error('script text not found');
    return found;
  };
  switch (input.operator) {
    case 'addText': {
      const created = {
        id: scriptingId('text'),
        name: input.name?.trim() || `Text.${String(scripting.texts.length + 1).padStart(3, '0')}`,
        source: input.source ?? 'import bpy\n',
        autoRun: false,
        trusted: false,
        registered: false,
      };
      scripting.texts.push(created);
      scripting.activeTextId = created.id;
      return { message: `added ${created.name}`, output: [] };
    }
    case 'deleteText': {
      const target = text();
      scripting.texts = scripting.texts.filter((entry) => entry.id !== target.id);
      scripting.activeTextId = scripting.texts[0]?.id ?? '';
      return { message: `deleted ${target.name}`, output: [] };
    }
    case 'updateText': {
      const target = text();
      if (input.source !== undefined) target.source = input.source.slice(0, 200000);
      if (input.name?.trim()) target.name = input.name.trim().slice(0, 200);
      scripting.activeTextId = target.id;
      return { message: `saved ${target.name}`, output: [] };
    }
    case 'runText': {
      if (input.source !== undefined) text().source = input.source.slice(0, 200000);
      const outcome = runScriptText(document, text().id);
      if (outcome.error) throw new Error(outcome.error);
      return { message: `ran ${text().name}`, output: outcome.output };
    }
    case 'headlessRun': {
      if (input.source !== undefined) text().source = input.source.slice(0, 200000);
      const outcome = runScriptText(document, text().id, true);
      return {
        message: outcome.error
          ? `job failed: ${outcome.error}`
          : `job done (${outcome.steps} steps)`,
        output: outcome.output,
      };
    }
    case 'runConsole': {
      const outcome = runConsoleLine(document, input.source ?? '');
      if (outcome.error) throw new Error(outcome.error);
      return {
        message: outcome.value || 'ok',
        output: outcome.value ? [...outcome.output, outcome.value] : outcome.output,
      };
    }
    case 'insertTemplate': {
      const template = scriptTemplate(input.template ?? 'operator');
      const created = {
        id: scriptingId('text'),
        name: template.name,
        source: template.source,
        autoRun: false,
        trusted: true,
        registered: false,
      };
      scripting.texts.push(created);
      scripting.activeTextId = created.id;
      scripting.trust.trustedTextIds = [...scripting.trust.trustedTextIds, created.id];
      return { message: `inserted ${template.name}`, output: [] };
    }
    case 'findReplace': {
      const target = text();
      const result = findReplaceScript(target.source, input.find ?? '', input.replace ?? '');
      target.source = result.source;
      return { message: `replaced ${result.count} occurrence(s)`, output: [] };
    }
    case 'toggleTrust': {
      const target = text();
      target.trusted = !target.trusted;
      scripting.trust.trustedTextIds = target.trusted
        ? [...new Set([...scripting.trust.trustedTextIds, target.id])]
        : scripting.trust.trustedTextIds.filter((id) => id !== target.id);
      return { message: `${target.name} trusted=${target.trusted}`, output: [] };
    }
    case 'toggleAutoRun': {
      if (input.textId) {
        const target = text();
        target.autoRun = !target.autoRun;
        return { message: `${target.name} auto-run=${target.autoRun}`, output: [] };
      }
      scripting.trust.autoRunEnabled = !scripting.trust.autoRunEnabled;
      scripting.trust.runOnLoad = scripting.trust.autoRunEnabled;
      return { message: `auto-run master=${scripting.trust.autoRunEnabled}`, output: [] };
    }
    case 'installAddon': {
      const result = validateManifest(input.manifest ?? '');
      if (!result.ok || !result.addon) throw new Error(result.errors.join('; '));
      const existing = scripting.addons.find((addon) => addon.id === result.addon?.id);
      if (existing) {
        existing.version = result.addon.version;
        existing.name = result.addon.name;
        existing.description = result.addon.description;
        logScript(scripting, 'info', `updated add-on ${existing.id} to ${existing.version}`);
        return { message: `updated ${existing.name} ${existing.version}`, output: [] };
      }
      scripting.addons.push(result.addon);
      return { message: `installed ${result.addon.name} ${result.addon.version}`, output: [] };
    }
    case 'toggleAddon': {
      const addon = scripting.addons.find((entry) => entry.id === input.addonId);
      if (!addon) throw new Error('add-on not found');
      addon.enabled = !addon.enabled;
      return { message: `${addon.name} enabled=${addon.enabled}`, output: [] };
    }
    case 'removeAddon': {
      const addon = scripting.addons.find((entry) => entry.id === input.addonId);
      if (!addon) throw new Error('add-on not found');
      if (addon.bundled) throw new Error('bundled add-ons can be disabled, not removed');
      scripting.addons = scripting.addons.filter((entry) => entry.id !== addon.id);
      return { message: `removed ${addon.name}`, output: [] };
    }
    case 'validateExtension': {
      const result = validateManifest(input.manifest ?? '');
      return {
        message: result.ok ? 'manifest valid' : `invalid: ${result.errors.join('; ')}`,
        output: result.errors,
      };
    }
    case 'addRepository': {
      const repository = {
        id: scriptingId('repo'),
        name: input.name?.trim() || 'Repository',
        url: (input.source ?? '').slice(0, 500),
        index: [],
      };
      scripting.repositories.push(repository);
      return { message: `added repository ${repository.name}`, output: [] };
    }
    case 'fireHandler': {
      const fired = fireScriptHandler(document, input.event ?? 'frameChangePost');
      return { message: `fired ${fired.length} handler(s)`, output: fired };
    }
    case 'tickTimers': {
      const fired = tickScriptTimers(document, input.value ?? Date.now());
      return { message: `fired ${fired.length} timer(s)`, output: fired };
    }
    case 'nodeWrangler': {
      const result = nodeWrangler(document, input.nodeOp ?? 'previewNode', input.nodeId ?? '');
      return { message: result.message, output: [JSON.stringify(result.detail)] };
    }
    case 'registerDriverFunction': {
      const name = (input.name ?? '').trim();
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) throw new Error('driver function name invalid');
      scripting.driverFunctions = [
        ...scripting.driverFunctions.filter((entry) => entry.name !== name),
        { name, expression: (input.expression ?? 'frame').slice(0, 2000) },
      ];
      return { message: `registered driver function ${name}`, output: [] };
    }
    case 'evaluateDriverFunction': {
      const value = evaluateDriverFunction(document, input.name ?? '', {
        frame: input.value ?? scripting.frameCurrent,
      });
      return { message: `${input.name} = ${value}`, output: [String(value)] };
    }
    case 'clearLog': {
      scripting.infoLog = [];
      return { message: 'log cleared', output: [] };
    }
    default:
      throw new Error(`unknown scripting operator ${input.operator}`);
  }
}
