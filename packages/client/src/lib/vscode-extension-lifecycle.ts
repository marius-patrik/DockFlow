/**
 * VS Code extensions parity (§14, PLAN row 49): the pure engine
 * behind install / uninstall / enable / disable, including the
 * per-workspace enablement overrides VS Code shows as
 * "Enabled (Workspace)" / "Disabled (Workspace)".
 *
 * Pure and shared client/server. There is no extension host and no
 * marketplace client yet: nothing here downloads, installs or runs
 * an extension — it resolves effective enablement from installed
 * state plus workspace overrides, applies lifecycle actions to that
 * state, and plans installs (extension dependencies and extension
 * packs expanded transitively) and uninstalls (dependents named)
 * so those surfaces have one canonical contract.
 *
 * Fail-closed with named issues: a malformed or duplicate id, an
 * override for an extension that is not installed, uninstalling a
 * built-in, enabling something not installed, or a dependency
 * cycle is reported by name and the state is left unchanged for
 * that entry, never silently guessed at. Extension ids are
 * case-insensitive (`publisher.name`) and normalise to lowercase.
 */

export type ExtensionEnablementScope = 'default' | 'global' | 'workspace';

export type ExtensionActionKind =
  | 'install'
  | 'uninstall'
  | 'enable'
  | 'disable'
  | 'enable-workspace'
  | 'disable-workspace'
  | 'clear-workspace-override';

export interface InstalledExtension {
  id: string;
  version?: string | undefined;
  builtin?: boolean | undefined;
  /** Global enablement; `undefined` means the default (enabled). */
  enabled?: boolean | undefined;
  /** Ids this extension needs installed to run. */
  extensionDependencies?: readonly string[] | undefined;
  /** Ids bundled by this extension pack; installed with it. */
  extensionPack?: readonly string[] | undefined;
}

export interface ExtensionLifecycleIssue {
  code:
    | 'invalid-id'
    | 'duplicate-id'
    | 'override-not-installed'
    | 'not-installed'
    | 'already-installed'
    | 'builtin-uninstall'
    | 'already-in-state'
    | 'dependency-cycle'
    | 'dependency-missing'
    | 'dependents-installed';
  message: string;
  entry?: string | undefined;
}

export interface ResolvedExtension {
  id: string;
  version?: string | undefined;
  builtin: boolean;
  /** Effective enablement in this workspace. */
  enabled: boolean;
  /** Which layer decided `enabled`. */
  scope: ExtensionEnablementScope;
  /** VS Code's label: Enabled / Disabled / Enabled (Workspace) / … */
  label: 'Enabled' | 'Disabled' | 'Enabled (Workspace)' | 'Disabled (Workspace)';
  canUninstall: boolean;
}

export interface ExtensionLifecycleState {
  installed: InstalledExtension[];
  /** Per-workspace overrides: extension id → enabled in workspace. */
  workspaceOverrides: Record<string, boolean>;
}

export interface ExtensionAction {
  kind: ExtensionActionKind;
  id: string;
  /** Version to record for `install`. */
  version?: string | undefined;
  builtin?: boolean | undefined;
  extensionDependencies?: readonly string[] | undefined;
  extensionPack?: readonly string[] | undefined;
}

export interface ExtensionActionResult {
  state: ExtensionLifecycleState;
  /** True when the action changed state. */
  applied: boolean;
  issues: ExtensionLifecycleIssue[];
}

export interface ExtensionInstallPlan {
  /** Ids to install, dependencies and pack members first. */
  toInstall: string[];
  /** Requested/expanded ids already installed. */
  alreadyInstalled: string[];
  issues: ExtensionLifecycleIssue[];
}

export interface ExtensionUninstallPlan {
  id: string;
  canUninstall: boolean;
  /** Installed extensions that depend on this one. */
  dependents: string[];
  issues: ExtensionLifecycleIssue[];
}

// Publisher and name: alphanumeric segments joined by single dashes,
// as the marketplace requires (no leading/trailing/double dashes).
const SEGMENT = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Normalise `publisher.name` to lowercase; `undefined` when malformed. */
export function normaliseExtensionId(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const text = raw.trim().toLowerCase();
  const dot = text.indexOf('.');
  if (dot <= 0 || dot !== text.lastIndexOf('.')) return undefined;
  const publisher = text.slice(0, dot);
  const name = text.slice(dot + 1);
  if (!SEGMENT.test(publisher) || !SEGMENT.test(name)) return undefined;
  return `${publisher}.${name}`;
}

function normaliseInstalled(
  installed: readonly InstalledExtension[],
  issues: ExtensionLifecycleIssue[],
): InstalledExtension[] {
  const out: InstalledExtension[] = [];
  const seen = new Set<string>();
  for (const entry of installed) {
    const id = normaliseExtensionId(entry.id);
    if (!id) {
      issues.push({
        code: 'invalid-id',
        message: `installed entry is not a valid publisher.name id: ${JSON.stringify(entry.id)}`,
        entry: typeof entry.id === 'string' ? entry.id : undefined,
      });
      continue;
    }
    if (seen.has(id)) {
      issues.push({
        code: 'duplicate-id',
        message: `duplicate installed extension: ${id}`,
        entry: id,
      });
      continue;
    }
    seen.add(id);
    out.push({ ...entry, id });
  }
  return out;
}

function normaliseOverrides(
  overrides: Readonly<Record<string, boolean>>,
  installedIds: ReadonlySet<string>,
  issues: ExtensionLifecycleIssue[],
): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const [rawId, enabled] of Object.entries(overrides)) {
    const id = normaliseExtensionId(rawId);
    if (!id) {
      issues.push({
        code: 'invalid-id',
        message: `workspace override is not a valid publisher.name id: ${JSON.stringify(rawId)}`,
        entry: rawId,
      });
      continue;
    }
    if (!installedIds.has(id)) {
      issues.push({
        code: 'override-not-installed',
        message: `workspace override for extension that is not installed: ${id}`,
        entry: id,
      });
      continue;
    }
    out[id] = enabled === true;
  }
  return out;
}

/**
 * Resolve effective enablement for one workspace: a workspace
 * override wins over the global setting, which wins over the
 * default (enabled). Sorted by id for stable rendering.
 */
export function resolveExtensionEnablement(
  installed: readonly InstalledExtension[],
  workspaceOverrides: Readonly<Record<string, boolean>> = {},
): { extensions: ResolvedExtension[]; issues: ExtensionLifecycleIssue[] } {
  const issues: ExtensionLifecycleIssue[] = [];
  const entries = normaliseInstalled(installed, issues);
  const overrides = normaliseOverrides(
    workspaceOverrides,
    new Set(entries.map((entry) => entry.id)),
    issues,
  );
  const extensions = entries
    .map((entry): ResolvedExtension => {
      const override = overrides[entry.id];
      const scope: ExtensionEnablementScope =
        override !== undefined ? 'workspace' : entry.enabled !== undefined ? 'global' : 'default';
      const enabled = override ?? entry.enabled ?? true;
      return {
        id: entry.id,
        version: entry.version,
        builtin: entry.builtin === true,
        enabled,
        scope,
        label:
          scope === 'workspace'
            ? enabled
              ? 'Enabled (Workspace)'
              : 'Disabled (Workspace)'
            : enabled
              ? 'Enabled'
              : 'Disabled',
        canUninstall: entry.builtin !== true,
      };
    })
    .sort((a, b) => a.id.localeCompare(b.id));
  return { extensions, issues };
}

/** Counts for the Extensions view sections/badges. */
export function extensionEnablementCounts(resolved: readonly ResolvedExtension[]): {
  installed: number;
  enabled: number;
  disabled: number;
  workspaceOverrides: number;
  builtin: number;
} {
  return {
    installed: resolved.length,
    enabled: resolved.filter((entry) => entry.enabled).length,
    disabled: resolved.filter((entry) => !entry.enabled).length,
    workspaceOverrides: resolved.filter((entry) => entry.scope === 'workspace').length,
    builtin: resolved.filter((entry) => entry.builtin).length,
  };
}

/**
 * Apply one lifecycle action. Refusals (built-in uninstall, acting
 * on something not installed, repeating the current state) return
 * the input state unchanged with a named issue. Uninstall also
 * drops the workspace override for that extension.
 */
export function applyExtensionAction(
  state: ExtensionLifecycleState,
  action: ExtensionAction,
): ExtensionActionResult {
  const issues: ExtensionLifecycleIssue[] = [];
  const installed = normaliseInstalled(state.installed, issues);
  const overrides = normaliseOverrides(
    state.workspaceOverrides,
    new Set(installed.map((entry) => entry.id)),
    issues,
  );
  const unchanged: ExtensionLifecycleState = { installed, workspaceOverrides: overrides };
  const id = normaliseExtensionId(action.id);
  if (!id) {
    issues.push({
      code: 'invalid-id',
      message: `action target is not a valid publisher.name id: ${JSON.stringify(action.id)}`,
      entry: typeof action.id === 'string' ? action.id : undefined,
    });
    return { state: unchanged, applied: false, issues };
  }
  const existing = installed.find((entry) => entry.id === id);

  if (action.kind === 'install') {
    if (existing) {
      issues.push({
        code: 'already-installed',
        message: `extension is already installed: ${id}`,
        entry: id,
      });
      return { state: unchanged, applied: false, issues };
    }
    const entry: InstalledExtension = {
      id,
      version: action.version,
      builtin: action.builtin,
      extensionDependencies: action.extensionDependencies,
      extensionPack: action.extensionPack,
    };
    return {
      state: { installed: [...installed, entry], workspaceOverrides: overrides },
      applied: true,
      issues,
    };
  }

  if (!existing) {
    issues.push({ code: 'not-installed', message: `extension is not installed: ${id}`, entry: id });
    return { state: unchanged, applied: false, issues };
  }

  if (action.kind === 'uninstall') {
    if (existing.builtin === true) {
      issues.push({
        code: 'builtin-uninstall',
        message: `built-in extensions can be disabled but not uninstalled: ${id}`,
        entry: id,
      });
      return { state: unchanged, applied: false, issues };
    }
    const nextOverrides = { ...overrides };
    delete nextOverrides[id];
    return {
      state: {
        installed: installed.filter((entry) => entry.id !== id),
        workspaceOverrides: nextOverrides,
      },
      applied: true,
      issues,
    };
  }

  if (action.kind === 'clear-workspace-override') {
    if (overrides[id] === undefined) {
      issues.push({
        code: 'already-in-state',
        message: `extension has no workspace override to clear: ${id}`,
        entry: id,
      });
      return { state: unchanged, applied: false, issues };
    }
    const nextOverrides = { ...overrides };
    delete nextOverrides[id];
    return { state: { installed, workspaceOverrides: nextOverrides }, applied: true, issues };
  }

  const workspace = action.kind === 'enable-workspace' || action.kind === 'disable-workspace';
  const target = action.kind === 'enable' || action.kind === 'enable-workspace';
  if (workspace) {
    if (overrides[id] === target) {
      issues.push({
        code: 'already-in-state',
        message: `extension is already ${target ? 'enabled' : 'disabled'} in this workspace: ${id}`,
        entry: id,
      });
      return { state: unchanged, applied: false, issues };
    }
    return {
      state: { installed, workspaceOverrides: { ...overrides, [id]: target } },
      applied: true,
      issues,
    };
  }
  if ((existing.enabled ?? true) === target) {
    issues.push({
      code: 'already-in-state',
      message: `extension is already ${target ? 'enabled' : 'disabled'} globally: ${id}`,
      entry: id,
    });
    return { state: unchanged, applied: false, issues };
  }
  return {
    state: {
      installed: installed.map((entry) =>
        entry.id === id ? { ...entry, enabled: target } : entry,
      ),
      workspaceOverrides: overrides,
    },
    applied: true,
    issues,
  };
}

/**
 * Plan installing `requested` from a catalogue: extension
 * dependencies and extension-pack members expand transitively and
 * come first in install order. Already-installed ids are listed,
 * ids missing from the catalogue and dependency cycles are named
 * issues and excluded from the plan.
 */
export function planExtensionInstall(
  requested: readonly string[],
  catalogue: readonly InstalledExtension[],
  installed: readonly InstalledExtension[] = [],
): ExtensionInstallPlan {
  const issues: ExtensionLifecycleIssue[] = [];
  const catalogueById = new Map(
    normaliseInstalled(catalogue, issues).map((entry) => [entry.id, entry]),
  );
  const installedIds = new Set(normaliseInstalled(installed, issues).map((entry) => entry.id));
  const toInstall: string[] = [];
  const alreadyInstalled: string[] = [];
  const done = new Set<string>();

  const visit = (rawId: string, trail: readonly string[]): void => {
    const id = normaliseExtensionId(rawId);
    if (!id) {
      issues.push({
        code: 'invalid-id',
        message: `install target is not a valid publisher.name id: ${JSON.stringify(rawId)}`,
        entry: rawId,
      });
      return;
    }
    if (done.has(id)) return;
    if (trail.includes(id)) {
      issues.push({
        code: 'dependency-cycle',
        message: `extension dependency cycle: ${[...trail, id].join(' -> ')}`,
        entry: id,
      });
      return;
    }
    if (installedIds.has(id)) {
      done.add(id);
      alreadyInstalled.push(id);
      return;
    }
    const entry = catalogueById.get(id);
    if (!entry) {
      done.add(id);
      issues.push({
        code: 'dependency-missing',
        message: `extension is not in the catalogue: ${id}`,
        entry: id,
      });
      return;
    }
    for (const dependency of entry.extensionDependencies ?? []) visit(dependency, [...trail, id]);
    for (const member of entry.extensionPack ?? []) visit(member, [...trail, id]);
    done.add(id);
    toInstall.push(id);
  };
  for (const id of requested) visit(id, []);
  return { toInstall, alreadyInstalled, issues };
}

/**
 * Plan uninstalling one extension: built-ins refuse, and installed
 * dependents (extensions listing it in `extensionDependencies`)
 * are named so the caller can warn before breaking them. Pack
 * membership alone does not block: removing a pack keeps members.
 */
export function planExtensionUninstall(
  id: string,
  installed: readonly InstalledExtension[],
): ExtensionUninstallPlan {
  const issues: ExtensionLifecycleIssue[] = [];
  const entries = normaliseInstalled(installed, issues);
  const target = normaliseExtensionId(id);
  if (!target) {
    issues.push({
      code: 'invalid-id',
      message: `uninstall target is not a valid publisher.name id: ${JSON.stringify(id)}`,
      entry: id,
    });
    return { id, canUninstall: false, dependents: [], issues };
  }
  const existing = entries.find((entry) => entry.id === target);
  if (!existing) {
    issues.push({
      code: 'not-installed',
      message: `extension is not installed: ${target}`,
      entry: target,
    });
    return { id: target, canUninstall: false, dependents: [], issues };
  }
  if (existing.builtin === true) {
    issues.push({
      code: 'builtin-uninstall',
      message: `built-in extensions can be disabled but not uninstalled: ${target}`,
      entry: target,
    });
    return { id: target, canUninstall: false, dependents: [], issues };
  }
  const dependents = entries
    .filter((entry) =>
      (entry.extensionDependencies ?? []).some(
        (dependency) => normaliseExtensionId(dependency) === target,
      ),
    )
    .map((entry) => entry.id)
    .sort();
  if (dependents.length > 0) {
    issues.push({
      code: 'dependents-installed',
      message: `installed extensions depend on ${target}: ${dependents.join(', ')}`,
      entry: target,
    });
  }
  return { id: target, canUninstall: true, dependents, issues };
}
