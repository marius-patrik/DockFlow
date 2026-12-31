import type { AppRouter } from '@dockflow/server/trpc';
import type { inferRouterInputs, inferRouterOutputs } from '@trpc/server';
import { createTRPCContext } from '@trpc/tanstack-react-query';

/**
 * Plugin-facing tRPC client context (PR994 static boundaries).
 *
 * This lives in the SDK — the public API surface for plugins — rather
 * than `@dockflow/lib`, because typing the context needs the server
 * router type and lib must never depend on the server package. The
 * client shell renders `TRPCProvider` from here (via its
 * `@/lib/trpc` shim), so shell and plugin hooks share one context.
 */
export const { TRPCProvider, useTRPC, useTRPCClient } = createTRPCContext<AppRouter>();

/**
 * Inferred router shapes — the single source of truth for client↔server
 * types (.agents/requirements/typed-trpc-boundaries.md). Domain aliases derive from
 * these; hand-written structural client mirrors stay deleted.
 */
export type RouterInputs = inferRouterInputs<AppRouter>;
export type RouterOutputs = inferRouterOutputs<AppRouter>;
export type AppClient = ReturnType<typeof useTRPCClient>;
