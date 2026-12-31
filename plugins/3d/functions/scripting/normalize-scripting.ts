import type {
  BlenderRegisteredClass,
  BlenderSceneDocument,
  BlenderScripting,
} from '../scene-types';
import { clamp } from './clamp';
import { defaultScripting } from './default-scripting';
import { normalizeAddon } from './normalize-addon';
import { normalizeText } from './normalize-text';
import { num } from './num';
import { str } from './str';

/** Junk-tolerant, identity-stable normalisation. */
export function normalizeScripting(document: BlenderSceneDocument): BlenderScripting {
  const raw = (document.scripting ?? {}) as Partial<BlenderScripting>;
  const base = defaultScripting();
  const scripting: BlenderScripting = {
    texts: (Array.isArray(raw.texts) ? raw.texts : base.texts).slice(0, 256).map(normalizeText),
    activeTextId: str(raw.activeTextId),
    frameCurrent: Math.round(num(raw.frameCurrent, 1)),
    registered: (Array.isArray(raw.registered) ? raw.registered : [])
      .slice(0, 512)
      .map((entry, i) => ({
        id: str(entry?.id) || `class-${i + 1}`,
        kind: (['operator', 'panel', 'menu', 'uiList', 'propertyGroup', 'gizmoGroup'].includes(
          entry?.kind,
        )
          ? entry.kind
          : 'operator') as BlenderRegisteredClass['kind'],
        name: str(entry?.name) || `script.class_${i + 1}`,
        label: str(entry?.label),
        region: str(entry?.region) || 'WINDOW',
        properties: (Array.isArray(entry?.properties) ? entry.properties : []).slice(0, 128),
        poll: str(entry?.poll),
        sourceTextId: str(entry?.sourceTextId),
      })),
    handlers: (Array.isArray(raw.handlers) ? raw.handlers : []).slice(0, 256).map((h, i) => ({
      id: str(h?.id) || `handler-${i + 1}`,
      event: str(h?.event) || 'frameChangePost',
      textId: str(h?.textId),
      functionName: str(h?.functionName),
      persistent: h?.persistent === true,
    })),
    timers: (Array.isArray(raw.timers) ? raw.timers : []).slice(0, 256).map((t, i) => ({
      id: str(t?.id) || `timer-${i + 1}`,
      textId: str(t?.textId),
      functionName: str(t?.functionName),
      intervalSeconds: clamp(num(t?.intervalSeconds, 1), 0.01, 86400),
      nextRunAt: num(t?.nextRunAt, 0),
      repeat: t?.repeat === true,
    })),
    keymaps: (Array.isArray(raw.keymaps) ? raw.keymaps : []).slice(0, 128).map((k, i) => ({
      id: str(k?.id) || `keymap-${i + 1}`,
      name: str(k?.name) || '3D View',
      spaceType: str(k?.spaceType) || 'VIEW_3D',
      bindings: (Array.isArray(k?.bindings) ? k.bindings : []).slice(0, 512).map((b) => ({
        type: str(b?.type) || 'A',
        value: str(b?.value) || 'PRESS',
        operator: str(b?.operator),
      })),
    })),
    addons: (Array.isArray(raw.addons) && raw.addons.length ? raw.addons : base.addons)
      .slice(0, 512)
      .map(normalizeAddon),
    repositories: (Array.isArray(raw.repositories) ? raw.repositories : base.repositories)
      .slice(0, 32)
      .map((r, i) => ({
        id: str(r?.id) || `repo-${i + 1}`,
        name: str(r?.name) || `Repository ${i + 1}`,
        url: str(r?.url),
        index: (Array.isArray(r?.index) ? r.index : []).slice(0, 1024).map((e) => ({
          id: str(e?.id),
          version: str(e?.version),
        })),
      })),
    driverFunctions: (Array.isArray(raw.driverFunctions) ? raw.driverFunctions : [])
      .slice(0, 256)
      .map((d) => ({ name: str(d?.name), expression: str(d?.expression) }))
      .filter((d) => d.name),
    customProperties:
      raw.customProperties && typeof raw.customProperties === 'object' ? raw.customProperties : {},
    consoleHistory: (Array.isArray(raw.consoleHistory) ? raw.consoleHistory : [])
      .slice(-200)
      .map((entry) => str(entry)),
    consoleVars: raw.consoleVars && typeof raw.consoleVars === 'object' ? raw.consoleVars : {},
    trust: {
      autoRunEnabled: raw.trust?.autoRunEnabled === true,
      runOnLoad: raw.trust?.runOnLoad === true,
      trustedTextIds: (Array.isArray(raw.trust?.trustedTextIds) ? raw.trust.trustedTextIds : [])
        .slice(0, 256)
        .map((id) => str(id)),
    },
    limits: {
      maxSteps: Math.round(clamp(num(raw.limits?.maxSteps, base.limits.maxSteps), 1000, 5000000)),
      maxOutputLines: Math.round(clamp(num(raw.limits?.maxOutputLines, 500), 10, 10000)),
      timeoutMs: Math.round(clamp(num(raw.limits?.timeoutMs, 5000), 100, 60000)),
    },
    infoLog: (Array.isArray(raw.infoLog) ? raw.infoLog : []).slice(-500).map((entry) => ({
      at: num(entry?.at, 0),
      level: (['info', 'warning', 'error'].includes(entry?.level) ? entry.level : 'info') as
        | 'info'
        | 'warning'
        | 'error',
      message: str(entry?.message),
    })),
    jobs: (Array.isArray(raw.jobs) ? raw.jobs : []).slice(-100).map((job, i) => ({
      id: str(job?.id) || `job-${i + 1}`,
      textId: str(job?.textId),
      status: job?.status === 'error' ? ('error' as const) : ('done' as const),
      startedAt: num(job?.startedAt, 0),
      finishedAt: num(job?.finishedAt, 0),
      log: (Array.isArray(job?.log) ? job.log : []).slice(0, 500).map((line) => str(line)),
      error: str(job?.error),
    })),
  };
  if (!scripting.texts.some((text) => text.id === scripting.activeTextId))
    scripting.activeTextId = scripting.texts[0]?.id ?? '';
  // Identity-stable: mutate the existing object so held references
  // (panel view model, operator locals) stay valid across calls.
  const target = (document.scripting ?? {}) as BlenderScripting;
  Object.assign(target, scripting);
  document.scripting = target;
  return target;
}
