import { ignoreCaughtError } from '../caught-error/ignore-caught-error';
import { enablePlugin } from './enable-plugin';
import type { DockflowPlugin, PluginContext, PluginHandle } from './types';

/**
 * Load and enable one composed plugin entry (Cordis plan D4,
 * issue #570): run the entry thunk, validate the module shape
 * (default export `{ name, inject?, apply }`, the `definePlugin`
 * shape), and enable it in `ctx`. A module that fails to import,
 * exports the wrong shape, or names a different plugin resolves
 * to a named error instead of throwing, so one broken plugin
 * never stops its siblings or core boot; the loader surfaces the
 * error as a diagnostic.
 */

export type LoadPluginEntryResult =
  { handle: PluginHandle; error: null } | { handle: null; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export async function loadPluginEntry(
  ctx: PluginContext,
  pluginId: string,
  load: () => Promise<unknown>,
): Promise<LoadPluginEntryResult> {
  let mod: unknown;
  try {
    mod = await load();
  } catch (error) {
    ignoreCaughtError('load plugin entry', error, 'load failure is returned as a named diagnostic');
    return {
      handle: null,
      error: `entry failed to load: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
  const definition = isRecord(mod) ? mod.default : undefined;
  if (!isRecord(definition) || typeof definition.apply !== 'function') {
    return {
      handle: null,
      error: 'entry must default-export the plugin shape { name, inject?, apply }',
    };
  }
  if (definition.name !== pluginId) {
    return {
      handle: null,
      error: `entry name ${String(definition.name)} does not equal plugin id ${pluginId}`,
    };
  }
  const handle = enablePlugin(ctx, definition as unknown as DockflowPlugin);
  // Settle immediate activation failures into the diagnostic; a
  // plugin waiting on injected services stays pending, which is a
  // composed state with a visible reason, not a load failure.
  const settled = Promise.resolve(handle).then(
    () => null,
    (error: unknown) => error,
  );
  const failure = await Promise.race([
    settled,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 0)),
  ]);
  if (failure !== null) {
    await handle.dispose().catch((error: unknown) => {
      ignoreCaughtError(
        'load plugin entry',
        error,
        'best-effort teardown; the primary outcome is already decided',
      );
    });
    return {
      handle: null,
      error: `entry failed to activate: ${failure instanceof Error ? failure.message : String(failure)}`,
    };
  }
  return { handle, error: null };
}
