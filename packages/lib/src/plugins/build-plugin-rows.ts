/**
 * Plugins UI view-model (Cordis plan D3, issue #570): merge the
 * `plugins.state` presentation — manifest catalog, both scopes'
 * sparse choices, resolved load orders, diagnostics — into the
 * rows one scope tab lists, in that scope's effective load order.
 * Pure and structural: the component renders, this decides.
 */

export type PluginUiScope = 'install' | 'account';

export interface PluginCatalogFact {
  id: string;
  title: string;
  version: string;
  source: 'in-tree' | 'data';
  path: string;
  hasClientEntry: boolean;
  hasServerEntry: boolean;
  serverRunning: boolean;
  inject: string[];
  provides: string[];
  permissions: string[];
}

export interface PluginScopeFact {
  enabled: Record<string, boolean>;
  order: string[];
}

export interface PluginResolvedFact {
  id: string;
  enabled: boolean;
  enabledSource: PluginUiScope | 'default';
  loadIndex: number;
}

export interface PluginDiagnosticFact {
  pluginId: string;
  paths: string[];
  reason: string;
}

/** The `plugins.state` presentation this view-model consumes. */
export interface PluginStateFact {
  available: string[];
  plugins: PluginCatalogFact[];
  diagnostics: PluginDiagnosticFact[];
  install: PluginScopeFact;
  account: PluginScopeFact;
  resolved: PluginResolvedFact[];
  installResolved: PluginResolvedFact[];
  canEditInstall: boolean;
}

export interface PluginRow {
  catalog: PluginCatalogFact;
  /** This scope's explicit choice; null inherits. */
  choice: boolean | null;
  /** Effective enable state in the scope being viewed. */
  enabled: boolean;
  /** Which scope decided `enabled` in the viewed resolution. */
  enabledSource: PluginUiScope | 'default';
  /** 0-based position in the viewed scope's load order. */
  loadIndex: number;
  diagnostics: PluginDiagnosticFact[];
}

/** A remembered choice for a plugin whose folder is currently absent. */
export interface DormantPluginChoice {
  id: string;
  choice: boolean | null;
  /** Placed in this scope's load order (restores on folder return). */
  placed: boolean;
}

export interface PluginRows {
  rows: PluginRow[];
  dormant: DormantPluginChoice[];
  /** Diagnostics naming no available plugin (excluded entries, reload). */
  orphanDiagnostics: PluginDiagnosticFact[];
}

function ownChoice(scope: PluginScopeFact, id: string): boolean | null {
  return Object.hasOwn(scope.enabled, id) ? (scope.enabled[id] as boolean) : null;
}

export function buildPluginRows(state: PluginStateFact, scope: PluginUiScope): PluginRows {
  const catalogById = new Map(state.plugins.map((entry) => [entry.id, entry]));
  const resolved = scope === 'install' ? state.installResolved : state.resolved;
  const scopeState = state[scope];
  const available = new Set(state.available);
  const rows = [...resolved]
    .sort((a, b) => a.loadIndex - b.loadIndex)
    .flatMap((entry) => {
      const catalog = catalogById.get(entry.id);
      if (!catalog) return [];
      return [
        {
          catalog,
          choice: ownChoice(scopeState, entry.id),
          enabled: entry.enabled,
          enabledSource: entry.enabledSource,
          loadIndex: entry.loadIndex,
          diagnostics: state.diagnostics.filter((diagnostic) => diagnostic.pluginId === entry.id),
        },
      ];
    });
  const dormantIds = [...new Set([...Object.keys(scopeState.enabled), ...scopeState.order])].filter(
    (id) => !available.has(id),
  );
  const dormant = dormantIds.map((id) => ({
    id,
    choice: ownChoice(scopeState, id),
    placed: scopeState.order.includes(id),
  }));
  const orphanDiagnostics = state.diagnostics.filter(
    (diagnostic) => !available.has(diagnostic.pluginId),
  );
  return { rows, dormant, orphanDiagnostics };
}
