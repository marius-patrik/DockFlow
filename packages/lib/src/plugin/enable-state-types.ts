/**
 * Plugin enable scope and load order (Cordis plan decision D3,
 * issue #570): the folder dictates availability — a plugin exists
 * exactly while its folder is present — and enable state layers on
 * top of that availability in two scopes. The install scope is the
 * default every account starts from; the account scope overrides it
 * per account. Both scopes can enable, disable and reorder.
 *
 * A scope state is sparse: `enabled` holds only explicit overrides
 * (an absent id inherits — account from install, install from the
 * enabled-by-default rule for a present folder), and `order` holds
 * only the ids that scope has placed (an absent id keeps its
 * lower-scope / folder position). Ids naming plugins whose folder
 * is currently absent stay in the state untouched, so removing and
 * re-adding a folder restores its enable choice and load position
 * exactly; resolution simply filters to what is available.
 */

/** The two scopes enable state is stored at. */
export type PluginEnableScope = 'install' | 'account';

/** Sparse enable/order choices for one scope. */
export interface PluginScopeState {
  /** Explicit enable overrides by plugin id; absent inherits. */
  enabled: Record<string, boolean>;
  /** Load-order placement, first loads first; absent ids follow. */
  order: string[];
}

/** Both scopes together, as persisted and as the API returns them. */
export interface PluginEnableState {
  install: PluginScopeState;
  account: PluginScopeState;
}

/** One available plugin after both scopes resolve against it. */
export interface ResolvedPlugin {
  id: string;
  /** Effective enable choice for this account on this install. */
  enabled: boolean;
  /** Which scope decided `enabled`; `default` is present-folder. */
  enabledSource: PluginEnableScope | 'default';
  /** Effective load position, 0-based, in resolved order. */
  loadIndex: number;
}

/** A single-scope edit. `enabled: null` clears the override. */
export type PluginScopeChange =
  | { type: 'set-enabled'; pluginId: string; enabled: boolean | null }
  | { type: 'set-order'; order: readonly string[] }
  /**
   * Move one plugin to `toIndex` in this scope's placed order,
   * inserting it there when the scope has not placed it yet.
   * `toIndex` clamps to the placed list, so keyboard/drag reorder
   * and agent callers never resend (or race) the whole order.
   */
  | { type: 'move'; pluginId: string; toIndex: number }
  | { type: 'reset' };

/**
 * Plugin ids are folder names: start alphanumeric, then
 * alphanumerics, dot, dash or underscore, at most 128 characters.
 * The same shape the API accepts and persisted state is read with.
 */
export const PLUGIN_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

/** The empty scope state: everything inherits, folder order rules. */
export const EMPTY_PLUGIN_SCOPE_STATE: PluginScopeState = { enabled: {}, order: [] };
