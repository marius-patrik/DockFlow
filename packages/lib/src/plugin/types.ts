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
 * Lifecycle states of a plugin handle, typed as the underlying
 * fiber state so `handle.state === PluginState.active` typechecks
 * behind the facade (cordis' FiberState is a const enum: bare
 * string literals are not assignable to it).
 */
export const PluginState: Record<
  | 'pending'
  | 'validating'
  | 'loading'
  | 'active'
  | 'updating'
  | 'unloading'
  | 'failed'
  | 'disposed',
  FiberState
> = {
  pending: 'PENDING' as FiberState,
  validating: 'VALIDATING' as FiberState,
  loading: 'LOADING' as FiberState,
  active: 'ACTIVE' as FiberState,
  updating: 'UPDATING' as FiberState,
  unloading: 'UNLOADING' as FiberState,
  failed: 'FAILED' as FiberState,
  disposed: 'DISPOSED' as FiberState,
};

export type PluginState = FiberState;
