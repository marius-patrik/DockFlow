import type { Component, Context, Disposable, Effect, Fiber, FiberState, Inject } from 'cordis';

/**
 * The context a Dockflow plugin interacts with. This is the Cordis
 * context behind the facade: plugins import this type (and everything
 * else plugin-shaped) from `@dockflow/lib/plugin`, never from
 * `cordis` directly, so an upstream breaking change is a one-package
 * fix in `packages/lib`.
 */
export type PluginContext = Context;

/** A live plugin instance; dispose it to disable the plugin. */
export type PluginHandle<T = unknown> = Fiber<T>;

/** Services a plugin requires before it activates. */
export type PluginInject = Inject;

/** Revertible registration returned from `apply` or `ctx.effect()`. */
export type PluginEffect = Effect;

export type { Disposable };

/** The component shape `definePlugin` produces and `enablePlugin` consumes. */
export type DockflowPlugin<Config = void> = Component.Object<Config>;

/**
 * Lifecycle states of a plugin handle. String-valued, mirroring the
 * underlying fiber states behind the facade. Cordis declares
 * `FiberState` as an ambient const enum, so its members cannot be
 * referenced as values under `verbatimModuleSyntax`; the literals
 * below carry the enum type directly.
 */
export const PluginState = {
  pending: 'PENDING' as FiberState,
  validating: 'VALIDATING' as FiberState,
  loading: 'LOADING' as FiberState,
  active: 'ACTIVE' as FiberState,
  updating: 'UPDATING' as FiberState,
  unloading: 'UNLOADING' as FiberState,
  failed: 'FAILED' as FiberState,
  disposed: 'DISPOSED' as FiberState,
} as const;

export type PluginState = FiberState;
