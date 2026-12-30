import type { StandardSchemaV1 } from '@standard-schema/spec';
import { Service } from 'cordis';
import { type DockflowPlugin, type PluginContext, type PluginInject } from './types';

export interface PluginDefinition<Config = void> {
  /** Stable plugin id, used in fiber diagnostics and the plugins UI. */
  name: string;
  /** Services required before activation; the plugin waits while any is absent. */
  inject?: PluginInject;
  /** Standard Schema validator (zod satisfies it) for the plugin config. */
  config?: StandardSchemaV1<unknown, Config>;
  /**
   * Register panels, procedures, services and effects on `ctx`.
   * Return a disposer (or register `ctx.effect(...)`) for everything
   * that must revert when the plugin is disabled or a required
   * service disappears.
   */
  apply: (ctx: PluginContext, config: Config) => unknown;
}

/**
 * Declare a Dockflow plugin. The single declaration shape every
 * plugin uses, client and server alike; the manifest projection
 * builds on this.
 */
export function definePlugin<Config = void>(
  definition: PluginDefinition<Config>,
): DockflowPlugin<Config> {
  if (!definition.name.trim()) {
    throw new Error('definePlugin: name must be a non-empty plugin id');
  }
  return {
    name: definition.name,
    ...(definition.inject ? { inject: definition.inject } : {}),
    // biome-ignore lint/style/useNamingConvention: Cordis Component.Object's own key name
    ...(definition.config ? { Config: definition.config } : {}),
    // A service constructed in `apply` is already tied to the
    // plugin fiber; returning it is the natural provider shape, so
    // normalize it away instead of letting Cordis read it as an
    // effect. Any other return value is an effect/disposer.
    apply: (ctx: PluginContext, config: Config) => {
      const result = definition.apply(ctx, config);
      return result instanceof Service ? undefined : result;
    },
  };
}
