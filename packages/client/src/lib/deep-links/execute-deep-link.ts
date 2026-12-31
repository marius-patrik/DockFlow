import type { SettingsFieldRequest } from '@/lib/palette/settings-field-request';

/**
 * Deep-link executor routing (PLAN row 23, plan custom-links.md): the
 * `ui.*` grammar mirrors the MCP UI tools (`ui.openPanel`,
 * `ui.runCommand`, `ui.runToolbarAction`) plus the settings intents
 * (`ui.openSettingsTab`, `ui.openSettingsField`); every other path is a
 * tRPC procedure by path. Dependencies are injected so routing is
 * unit-testable without the shell; DeepLinkHost wires the real
 * registries (the same ones a click uses).
 *
 * Gated two-step: `_confirm` is enforced only on the MCP surface
 * (packages/server/src/mcp/call-tool.ts redeems a confirmation token);
 * the tRPC procedures themselves take no `_confirm`. On the link
 * surface the DeepLinkHost confirmation sheet is therefore the gate —
 * gated links always confirm there before this executor runs — and
 * reserved MCP fields (`_confirm`, `_idempotencyKey`) riding in a link
 * are stripped here so they never reach a procedure's input schema.
 */
export interface DeepLinkExecutorDeps {
  openPanel: (panelId: string) => void;
  requestSettingsTab: (tab: string) => void;
  requestSettingsField: (request: SettingsFieldRequest) => void;
  /** Keybinding-registry command by id; false = unknown command. */
  runCommand: (commandId: string) => boolean;
  /** Active-panel toolbar/context action by id; false = unknown action. */
  runToolbarAction: (actionId: string) => boolean;
  trpc: Record<string, unknown>;
}

function stringField(input: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = input[key];
    if (typeof value === 'string' && value) return value;
  }
  return '';
}

function executeUiDeepLink(
  path: string,
  input: Record<string, unknown>,
  deps: DeepLinkExecutorDeps,
): boolean {
  if (path === 'ui.openPanel') {
    const panelId = stringField(input, 'panelId');
    if (!panelId) throw new Error('ui.openPanel needs panelId');
    deps.openPanel(panelId);
    const tab = stringField(input, 'tab');
    if (tab) deps.requestSettingsTab(tab);
    return true;
  }
  if (path === 'ui.openSettingsTab') {
    const tab = stringField(input, 'tab');
    if (!tab) throw new Error('ui.openSettingsTab needs tab');
    deps.openPanel('settings');
    deps.requestSettingsTab(tab);
    return true;
  }
  if (path === 'ui.openSettingsField') {
    const fieldKey = stringField(input, 'fieldKey', 'field');
    if (!fieldKey) throw new Error('ui.openSettingsField needs fieldKey');
    const sectionId = stringField(input, 'sectionId', 'section');
    // Same order as the palette/help surfaces: record the pending field
    // request first so it survives the panel mounting, then open it.
    deps.requestSettingsField(sectionId ? { sectionId, fieldKey } : { fieldKey });
    deps.openPanel('settings');
    return true;
  }
  if (path === 'ui.runCommand') {
    const commandId = stringField(input, 'commandId', 'id');
    if (!commandId) throw new Error('ui.runCommand needs commandId');
    if (!deps.runCommand(commandId)) throw new Error(`Unknown command "${commandId}"`);
    return true;
  }
  if (path === 'ui.runToolbarAction') {
    const actionId = stringField(input, 'actionId', 'id');
    if (!actionId) throw new Error('ui.runToolbarAction needs actionId');
    if (!deps.runToolbarAction(actionId)) {
      throw new Error(`Unknown toolbar action "${actionId}"`);
    }
    return true;
  }
  return false;
}

export async function executeDeepLink(
  path: string,
  input: Record<string, unknown>,
  deps: DeepLinkExecutorDeps,
): Promise<void> {
  if (executeUiDeepLink(path, input, deps)) return;
  if (path.startsWith('ui.')) throw new Error(`Unknown action "${path}"`);
  // tRPC procedure by path: traverse the typed client proxy; the leaf's
  // own zod schema validates input server-side exactly like UI/MCP calls.
  let node: unknown = deps.trpc;
  for (const segment of path.split('.')) {
    if (!node || typeof node !== 'object') throw new Error(`Unknown action "${path}"`);
    node = (node as Record<string, unknown>)[segment];
  }
  const leaf = node as {
    query?: (input: unknown) => Promise<unknown>;
    mutate?: (input: unknown) => Promise<unknown>;
  } | null;
  const { _confirm: _reservedConfirm, _idempotencyKey: _reservedKey, ...procedureInput } = input;
  if (leaf?.mutate) await leaf.mutate(procedureInput);
  else if (leaf?.query) await leaf.query(procedureInput);
  else throw new Error(`Unknown action "${path}"`);
}
