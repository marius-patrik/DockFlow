/** Part 3 of 4 — split from ../scripting.ts; entry re-exports all parts. */
import type {
  BlenderSceneDocument,
  BlenderScriptProperty,
  BlenderScriptValue,
} from '../scene-types';
import {
  Environment,
  Interpreter,
  isScriptClass,
  isScriptClosure,
  MATH_MODULE,
  ScriptError,
  ScriptFacade,
  type ScriptRuntimeValue,
  scriptBuiltins,
  scriptRepr,
  scriptStr,
  toScriptValue,
} from '../scripting-interpreter';
import { API_DOCS, clamp, logScript, normalizeScripting, scriptingId } from './part-01';
import type { ScriptRuntime } from './part-02';
import {
  builtinValue,
  collectionFacade,
  contextFacade,
  objectFacade,
  opsFacade,
  propertyDefinition,
  registerClassValue,
} from './part-02';

export function bpyFacade(runtime: ScriptRuntime, interpreter: () => Interpreter): ScriptFacade {
  const data = new ScriptFacade('BlendData', (name) => {
    switch (name) {
      case 'objects':
        return collectionFacade('Objects', () =>
          runtime.document.objects.map((object) => ({
            name: object.name,
            value: objectFacade(runtime, object),
          })),
        );
      case 'materials':
        return collectionFacade('Materials', () =>
          (runtime.document.materials ?? []).map((material) => ({
            name: material.name,
            value: { name: material.name, use_nodes: material.useNodes },
          })),
        );
      case 'texts':
        return collectionFacade('Texts', () =>
          runtime.scripting.texts.map((text) => ({
            name: text.name,
            value: { name: text.name, source: text.source },
          })),
        );
      case 'filepath':
        return '';
      default:
        return undefined;
    }
  });
  const typeNames = [
    'Operator',
    'Panel',
    'Menu',
    'UIList',
    'PropertyGroup',
    'GizmoGroup',
    'Node',
    'AddonPreferences',
  ];
  const types = new ScriptFacade('Types', (name) =>
    typeNames.includes(name) ? { __class: { name, members: {} } } : undefined,
  );
  const props = new ScriptFacade('Props', (name) => {
    const map: Record<string, BlenderScriptProperty['type']> = {
      FloatProperty: 'float',
      IntProperty: 'int',
      BoolProperty: 'bool',
      StringProperty: 'string',
      EnumProperty: 'enum',
      FloatVectorProperty: 'floatVector',
      FloatVectorColorProperty: 'color',
    };
    const type = map[name];
    return type ? propertyDefinition(type) : undefined;
  });
  const utils = new ScriptFacade('Utils', (name) => {
    if (name === 'register_class')
      return builtinValue((args) => registerClassValue(runtime, args[0] as ScriptRuntimeValue));
    if (name === 'unregister_class')
      return builtinValue((args) => {
        const value = args[0] as ScriptRuntimeValue;
        const idname = isScriptClass(value)
          ? scriptStr(value.__class.members.bl_idname ?? value.__class.name)
          : scriptStr(value);
        runtime.scripting.registered = runtime.scripting.registered.filter(
          (entry) => entry.name !== idname,
        );
        runtime.closures.delete(idname);
        return null;
      });
    if (name === 'user_resource')
      return builtinValue(
        (args) => `dockflow://user/${scriptStr(args[0] ?? 'scripts').toLowerCase()}`,
      );
    if (name === 'previews')
      return new ScriptFacade('Previews', (inner) =>
        inner === 'new' ? builtinValue(() => ({ previews: [] })) : undefined,
      );
    return undefined;
  });
  const handlers = new ScriptFacade('Handlers', (name) => {
    const event = name.replace(/_([a-z])/g, (_m, ch: string) => ch.toUpperCase());
    return new ScriptFacade(`HandlerList.${name}`, (method) => {
      if (method === 'append')
        return builtinValue((args) => {
          const fn = args[0] as ScriptRuntimeValue;
          const functionName = isScriptClosure(fn) ? fn.__closure.name : '';
          if (!functionName) throw new ScriptError('handler must be a script function', 0);
          runtime.scripting.handlers = [
            ...runtime.scripting.handlers.filter(
              (handler) => !(handler.event === event && handler.functionName === functionName),
            ),
            {
              id: scriptingId('handler'),
              event,
              textId: runtime.currentTextId,
              functionName,
              persistent: false,
            },
          ];
          return null;
        });
      if (method === 'remove')
        return builtinValue((args) => {
          const fn = args[0] as ScriptRuntimeValue;
          const functionName = isScriptClosure(fn) ? fn.__closure.name : '';
          runtime.scripting.handlers = runtime.scripting.handlers.filter(
            (handler) => !(handler.event === event && handler.functionName === functionName),
          );
          return null;
        });
      return undefined;
    });
  });
  const app = new ScriptFacade('App', (name) => {
    switch (name) {
      case 'version':
        return [4, 2, 0];
      case 'version_string':
        return '4.2.0-dockflow';
      case 'handlers':
        return handlers;
      case 'timers':
        return new ScriptFacade('Timers', (method) => {
          if (method !== 'register') return undefined;
          return builtinValue((args, kwargs) => {
            const fn = args[0] as ScriptRuntimeValue;
            const functionName = isScriptClosure(fn) ? fn.__closure.name : '';
            if (!functionName) throw new ScriptError('timer must be a script function', 0);
            const interval = typeof kwargs.first_interval === 'number' ? kwargs.first_interval : 1;
            runtime.scripting.timers = runtime.scripting.timers.filter(
              (timer) =>
                !(timer.textId === runtime.currentTextId && timer.functionName === functionName),
            );
            runtime.scripting.timers.push({
              id: scriptingId('timer'),
              textId: runtime.currentTextId,
              functionName,
              intervalSeconds: clamp(interval, 0.01, 86400),
              nextRunAt: Date.now() + interval * 1000,
              repeat: kwargs.persistent === true,
            });
            return null;
          });
        });
      case 'driver_namespace':
        return new ScriptFacade(
          'DriverNamespace',
          (key) => {
            const found = runtime.scripting.driverFunctions.find((entry) => entry.name === key);
            return found ? found.expression : undefined;
          },
          undefined,
          {
            get: (key) =>
              runtime.scripting.driverFunctions.find((entry) => entry.name === key)?.expression,
            set: (key, value) => {
              const functionName = isScriptClosure(value) ? value.__closure.name : '';
              const expression = functionName
                ? `__script__:${runtime.currentTextId}:${functionName}`
                : scriptStr(value);
              runtime.scripting.driverFunctions = [
                ...runtime.scripting.driverFunctions.filter((entry) => entry.name !== key),
                { name: key.slice(0, 100), expression },
              ];
            },
          },
        );
      default:
        return undefined;
    }
  });
  const path = new ScriptFacade('Path', (name) => {
    if (name === 'abspath')
      return builtinValue((args) => scriptStr(args[0] ?? '').replace(/^\/\//, 'dockflow://scene/'));
    if (name === 'basename')
      return builtinValue(
        (args) =>
          scriptStr(args[0] ?? '')
            .split('/')
            .pop() ?? '',
      );
    if (name === 'relpath')
      return builtinValue(
        (args) => `//${scriptStr(args[0] ?? '').replace(/^dockflow:\/\/scene\//, '')}`,
      );
    return undefined;
  });
  return new ScriptFacade('bpy', (name) => {
    switch (name) {
      case 'data':
        return data;
      case 'context':
        return contextFacade(runtime);
      case 'ops':
        return opsFacade(runtime, interpreter);
      case 'types':
        return types;
      case 'props':
        return props;
      case 'utils':
        return utils;
      case 'app':
        return app;
      case 'path':
        return path;
      default:
        return undefined;
    }
  });
}

export function makeRuntime(document: BlenderSceneDocument): ScriptRuntime {
  const scripting = normalizeScripting(document);
  return {
    document,
    scripting,
    selected: new Set(document.objects[0] ? [document.objects[0].id] : []),
    activeId: document.objects[0]?.id ?? '',
    mode: 'OBJECT',
    currentTextId: '',
    depth: 0,
    closures: new Map(),
  };
}

export function runScriptSource(
  runtime: ScriptRuntime,
  source: string,
  textId: string,
  seedVars: Record<string, BlenderScriptValue> = {},
  seedBpy = false,
): { output: string[]; value: ScriptRuntimeValue; env: Environment; steps: number } {
  const env = new Environment();
  let interpreter: Interpreter;
  const bpy = bpyFacade(runtime, () => interpreter);
  interpreter = new Interpreter(env, runtime.scripting.limits, {
    bpy,
    math: MATH_MODULE,
  });
  if (seedBpy) {
    env.define('bpy', bpy);
    env.define('math', MATH_MODULE);
  }
  for (const [name, value] of Object.entries(scriptBuiltins(() => interpreter)))
    env.define(name, value);
  for (const [name, value] of Object.entries(seedVars))
    env.define(name, value as ScriptRuntimeValue);
  const previousText = runtime.currentTextId;
  runtime.currentTextId = textId;
  runtime.depth++;
  try {
    const result = interpreter.run(source);
    return { ...result, env };
  } finally {
    runtime.currentTextId = previousText;
    runtime.depth--;
  }
}

export interface ScriptRunOutcome {
  output: string[];
  error: string;
  steps: number;
}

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

/** Console: statement or expression, JSON-safe namespace persists. */
export function runConsoleLine(
  document: BlenderSceneDocument,
  source: string,
): ScriptRunOutcome & { value: string } {
  const runtime = makeRuntime(document);
  runtime.scripting.consoleHistory = [...runtime.scripting.consoleHistory.slice(-199), source];
  try {
    const result = runScriptSource(runtime, source, '', runtime.scripting.consoleVars, true);
    const vars: Record<string, BlenderScriptValue> = {};
    for (const [name, value] of result.env.vars) {
      if (name.startsWith('__')) continue;
      const projected = toScriptValue(value);
      if (projected !== undefined) vars[name] = projected;
    }
    runtime.scripting.consoleVars = vars;
    const valueText = result.value === null ? '' : scriptRepr(result.value);
    for (const line of result.output) logScript(runtime.scripting, 'info', line);
    if (valueText) logScript(runtime.scripting, 'info', valueText);
    return { output: result.output, error: '', steps: result.steps, value: valueText };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'console failed';
    logScript(runtime.scripting, 'error', message);
    return { output: [], error: message, steps: 0, value: '' };
  }
}

export function consoleCompletions(document: BlenderSceneDocument, prefix: string): string[] {
  const scripting = normalizeScripting(document);
  const candidates = [
    ...API_DOCS.map((entry) => entry.path),
    ...Object.keys(scripting.consoleVars),
    'bpy',
    'print',
    'len',
    'range',
    'list',
    'dict',
    'sorted',
    'enumerate',
  ];
  const needle = prefix.trim();
  return [...new Set(candidates.filter((candidate) => candidate.startsWith(needle)))].slice(0, 24);
}

export function callScriptFunction(
  document: BlenderSceneDocument,
  textId: string,
  functionName: string,
  args: ScriptRuntimeValue[],
): ScriptRuntimeValue {
  const runtime = makeRuntime(document);
  const text = runtime.scripting.texts.find((entry) => entry.id === textId);
  if (!text) throw new Error('script text not found');
  const result = runScriptSource(runtime, text.source, text.id);
  const fn = result.env.lookup(functionName);
  if (!fn) throw new Error(`function ${functionName} not found in ${text.name}`);
  const env = new Environment();
  let interpreter: Interpreter;
  interpreter = new Interpreter(env, runtime.scripting.limits, {
    bpy: bpyFacade(runtime, () => interpreter),
    math: MATH_MODULE,
  });
  return interpreter.callValue(fn, args, {}, 0);
}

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

export function evaluateDriverFunction(
  document: BlenderSceneDocument,
  name: string,
  variables: Record<string, number>,
): number {
  const scripting = normalizeScripting(document);
  const entry = scripting.driverFunctions.find((candidate) => candidate.name === name);
  if (!entry) throw new Error(`driver function ${name} not found`);
  const scriptMatch = /^__script__:([^:]+):(.+)$/.exec(entry.expression);
  if (scriptMatch) {
    const args = Object.values(variables);
    const value = callScriptFunction(
      document,
      scriptMatch[1] as string,
      scriptMatch[2] as string,
      args,
    );
    if (typeof value !== 'number') throw new Error('driver function did not return a number');
    return value;
  }
  const runtime = makeRuntime(document);
  const result = runScriptSource(runtime, entry.expression, '', variables);
  if (typeof result.value !== 'number')
    throw new Error('driver expression did not evaluate to a number');
  return result.value;
}

/** Node Wrangler core over the first material node tree. */
export function nodeWrangler(
  document: BlenderSceneDocument,
  op: string,
  nodeId = '',
): { message: string; detail: Record<string, BlenderScriptValue> } {
  const material = (document.materials ?? []).find((entry) => entry.nodeTree);
  if (!material?.nodeTree)
    throw new Error('no material node tree; add a material with nodes first');
  const tree = material.nodeTree;
  const node = tree.nodes.find((entry) => entry.id === nodeId) ?? tree.nodes[0];
  if (!node) throw new Error('node tree is empty');
  switch (op) {
    case 'previewNode': {
      for (const entry of tree.nodes) entry.props.preview = entry.id === node.id;
      return { message: `previewing ${node.name}`, detail: { nodeId: node.id } };
    }
    case 'frameSelected': {
      const selected = tree.nodes.filter((entry) => entry.props.selected === true);
      const framed = selected.length ? selected : tree.nodes;
      const xs = framed.map((entry) => entry.x);
      const ys = framed.map((entry) => entry.y);
      const bounds = {
        minX: Math.min(...xs),
        minY: Math.min(...ys),
        maxX: Math.max(...xs),
        maxY: Math.max(...ys),
      };
      return {
        message: `framed ${framed.length} nodes`,
        detail: { ...bounds, count: framed.length },
      };
    }
    case 'mixInsert': {
      const mix = {
        id: scriptingId('node'),
        type: 'MixRGB',
        name: 'Mix',
        x: node.x + 220,
        y: node.y,
        inputs: {},
        props: { blendType: 'MIX', factor: 0.5 },
      };
      const outgoing = tree.links.filter((link) => link.fromNode === node.id);
      for (const link of outgoing) link.fromNode = mix.id;
      tree.nodes.push(mix);
      tree.links.push({
        id: scriptingId('link'),
        fromNode: node.id,
        fromSocket: 'Color',
        toNode: mix.id,
        toSocket: 'Color1',
      });
      return { message: `inserted Mix after ${node.name}`, detail: { nodeId: mix.id } };
    }
    case 'lazyConnect': {
      const target =
        tree.nodes.find((entry) => entry.id !== node.id && entry.id === nodeId) ??
        tree.nodes.find((entry) => entry.id !== node.id);
      if (!target) throw new Error('lazy connect needs a second node');
      const link = {
        id: scriptingId('link'),
        fromNode: node.id,
        fromSocket: 'Color',
        toNode: target.id,
        toSocket: 'Color',
      };
      tree.links.push(link);
      return { message: `connected ${node.name} -> ${target.name}`, detail: { linkId: link.id } };
    }
    case 'reloadImages': {
      const images = tree.nodes.filter((entry) => entry.type.includes('Image'));
      for (const image of images) image.props.reloadedAt = Date.now();
      return { message: `reloaded ${images.length} image nodes`, detail: { count: images.length } };
    }
    case 'cycleBlendType': {
      const blends = ['MIX', 'ADD', 'MULTIPLY', 'SCREEN', 'OVERLAY'];
      const current = typeof node.props.blendType === 'string' ? node.props.blendType : 'MIX';
      const next = blends[(blends.indexOf(current) + 1) % blends.length] as string;
      node.props.blendType = next;
      return { message: `${node.name} blend ${next}`, detail: { blendType: next } };
    }
    case 'textureSetup': {
      const setup = ['TexCoord', 'Mapping', 'ImageTexture'].map((type, index) => ({
        id: scriptingId('node'),
        type,
        name: type,
        x: node.x - 660 + index * 220,
        y: node.y,
        inputs: {},
        props: {},
      }));
      tree.nodes.push(...setup);
      tree.links.push(
        {
          id: scriptingId('link'),
          fromNode: setup[0]?.id ?? '',
          fromSocket: 'UV',
          toNode: setup[1]?.id ?? '',
          toSocket: 'Vector',
        },
        {
          id: scriptingId('link'),
          fromNode: setup[1]?.id ?? '',
          fromSocket: 'Vector',
          toNode: setup[2]?.id ?? '',
          toSocket: 'Vector',
        },
        {
          id: scriptingId('link'),
          fromNode: setup[2]?.id ?? '',
          fromSocket: 'Color',
          toNode: node.id,
          toSocket: 'Base Color',
        },
      );
      return {
        message: `texture setup for ${node.name}`,
        detail: { nodes: setup.map((entry) => entry.type) },
      };
    }
    default:
      throw new Error(`unknown Node Wrangler operation ${op}`);
  }
}
