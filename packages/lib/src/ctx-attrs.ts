import type { ContextTargetType } from './context-target';

/**
 * Data attributes declaring an element a context target. Payload keys
 * are kebab-cased (`libId` → `data-ctx-lib-id`, read back as payload
 * key `lib-id`): React requires lowercase `data-*` attribute names and
 * warns on camelCase ones.
 */
export function ctxAttrs(
  type: ContextTargetType,
  payload: Record<string, string | undefined> = {},
): Record<string, string> {
  const attrs: Record<string, string> = { 'data-ctx-type': type };
  for (const [key, value] of Object.entries(payload)) {
    if (value === undefined) continue;
    const name = key
      .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
      .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
      .toLowerCase();
    attrs[`data-ctx-${name}`] = value;
  }
  return attrs;
}
