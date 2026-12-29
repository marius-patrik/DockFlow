import type { inferRouterInputs, inferRouterOutputs } from '@trpc/server';
import { createTRPCContext } from '@trpc/tanstack-react-query';
import type { AppRouter } from '@/server/trpc';

export const { TRPCProvider, useTRPC, useTRPCClient } = createTRPCContext<AppRouter>();

/**
 * Inferred router shapes — the single source of truth for client↔server
 * types (.agents/notes/plans/typed-trpc-boundaries.md). Domain aliases derive from
 * these; hand-written structural client mirrors stay deleted.
 */
export type RouterInputs = inferRouterInputs<AppRouter>;
export type RouterOutputs = inferRouterOutputs<AppRouter>;
export type AppClient = ReturnType<typeof useTRPCClient>;
