import type { PluginEnableState, ResolvedPlugin } from './enable-state-types';

/**
 * Resolve both scopes against the plugins the folder currently
 * makes available, in effective load order. `available` is the
 * folder's own order (the generated index / drop-in scan order);
 * it is the final tiebreak, so a plugin nobody has placed loads
 * where its folder puts it. Placement precedence: the account
 * scope's order first, then the install scope's order for ids the
 * account has not placed, then folder order. Enable precedence:
 * account override, then install override, then enabled — a
 * present folder is on unless a scope turned it off. Duplicate
 * or absent-folder ids in any input never produce a row: only
 * available plugins resolve, each exactly once.
 */
export function resolvePluginLoadOrder(
  available: readonly string[],
  state: PluginEnableState,
): ResolvedPlugin[] {
  const availableIds = [...new Set(available)];
  const availableSet = new Set(availableIds);
  const placed: string[] = [];
  for (const id of [...state.account.order, ...state.install.order, ...availableIds]) {
    if (availableSet.has(id) && !placed.includes(id)) placed.push(id);
  }
  return placed.map((id, loadIndex) => {
    // Own-property reads: a plugin id may shadow an Object member
    // name (`constructor`), which must not read as an override.
    const accountChoice = Object.hasOwn(state.account.enabled, id)
      ? state.account.enabled[id]
      : undefined;
    if (accountChoice !== undefined) {
      return { id, enabled: accountChoice, enabledSource: 'account', loadIndex };
    }
    const installChoice = Object.hasOwn(state.install.enabled, id)
      ? state.install.enabled[id]
      : undefined;
    if (installChoice !== undefined) {
      return { id, enabled: installChoice, enabledSource: 'install', loadIndex };
    }
    return { id, enabled: true, enabledSource: 'default', loadIndex };
  });
}
