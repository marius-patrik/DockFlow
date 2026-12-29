/**
 * Global-toolbar customisation (UX checklist §20 Shell): the order the
 * user moved toolbar actions into and the actions they hid, persisted
 * as the account-synced settings extra
 * `general.toolbarActionCustomisation`. Shape:
 * `{ order: string[], hidden: string[] }` of toolbar action ids.
 * Parsing is fail-closed: anything malformed resolves to no
 * customisation, never a throw in the shell.
 */
export interface ToolbarCustomisation {
  order: string[];
  hidden: string[];
}

export const TOOLBAR_CUSTOMISATION_CAP = 128;

function resolveIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const ids: string[] = [];
  for (const id of value) {
    if (typeof id === 'string' && id && !ids.includes(id)) ids.push(id);
  }
  return ids.slice(0, TOOLBAR_CUSTOMISATION_CAP);
}

export function resolveToolbarCustomisation(value: unknown): ToolbarCustomisation {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return { order: [], hidden: [] };
  }
  const record = value as Record<string, unknown>;
  return { order: resolveIds(record.order), hidden: resolveIds(record.hidden) };
}
