import type { AppRouter } from '@dockflow/server/trpc';
import type { inferRouterInputs, inferRouterOutputs } from '@trpc/server';
import { createTRPCContext } from '@trpc/tanstack-react-query';

export const { TRPCProvider, useTRPC, useTRPCClient } = createTRPCContext<AppRouter>();

/**
 * Inferred router shapes — the single source of truth for client↔server
 * types (.agents/notes/requirements/typed-trpc-boundaries.md). Domain aliases derive from
 * these; hand-written structural client mirrors stay deleted.
 */
export type RouterInputs = inferRouterInputs<AppRouter>;
export type RouterOutputs = inferRouterOutputs<AppRouter>;
export type AppClient = ReturnType<typeof useTRPCClient>;
