import {
  type ContextMenuConfig,
  type ContextMenuCustomAction,
  type ContextMenuTargetConfig,
  CUSTOM_KINDS,
  type CustomActionKind,
  EMPTY_CONTEXT_MENU_CONFIG,
} from './context-menu-config';
import { isRecord } from './context-menu-config-is-record';
import { stringList } from './context-menu-config-string-list';
import { stringRecord } from './context-menu-config-string-record';

function parseTargetConfig(raw: unknown): ContextMenuTargetConfig | null {
  if (!isRecord(raw)) return null;
  const config: ContextMenuTargetConfig = {
    hidden: stringList(raw.hidden),
    order: stringList(raw.order),
    labels: stringRecord(raw.labels),
    groups: stringRecord(raw.groups),
    groupOrder: stringList(raw.groupOrder),
    groupLabels: stringRecord(raw.groupLabels),
    sections: stringList(raw.sections),
    hiddenSections: stringList(raw.hiddenSections),
    rootSections: stringList(raw.rootSections),
  };
  return Object.values(config).some((value) => value !== undefined) ? config : null;
}

function parseCustomAction(raw: unknown): ContextMenuCustomAction | null {
  if (!isRecord(raw)) return null;
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  const label = typeof raw.label === 'string' ? raw.label.trim() : '';
  const value = typeof raw.value === 'string' ? raw.value : '';
  if (!id || !label || !value) return null;
  if (!CUSTOM_KINDS.includes(raw.kind as CustomActionKind)) return null;
  return {
    id,
    label,
    kind: raw.kind as CustomActionKind,
    value,
    group: typeof raw.group === 'string' && raw.group ? raw.group : undefined,
    targets: stringList(raw.targets),
    confirm: raw.confirm === true ? true : undefined,
  };
}

/** Parse + sanitise an unknown config (settings value / imported JSON). */
export function parseContextMenuConfig(raw: unknown): ContextMenuConfig {
  if (!isRecord(raw)) return EMPTY_CONTEXT_MENU_CONFIG;
  const targets: Record<string, ContextMenuTargetConfig> = {};
  if (isRecord(raw.targets)) {
    for (const [scope, entry] of Object.entries(raw.targets)) {
      const parsed = parseTargetConfig(entry);
      if (parsed) targets[scope] = parsed;
    }
  }
  const customActions = Array.isArray(raw.customActions)
    ? raw.customActions
        .map(parseCustomAction)
        .filter((entry): entry is ContextMenuCustomAction => entry !== null)
    : [];
  return { version: 1, targets, customActions };
}
