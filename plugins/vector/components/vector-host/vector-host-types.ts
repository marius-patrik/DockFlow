import type { UseMutationOptions, UseQueryOptions } from '@tanstack/react-query';
import type { VectorProcedureTypesPart01 } from './vector-procedure-types-part-01';
import type { VectorProcedureTypesPart02 } from './vector-procedure-types-part-02';
import type { VectorProcedureTypesPart03 } from './vector-procedure-types-part-03';
import type { VectorProcedureTypesPart04 } from './vector-procedure-types-part-04';

/**
 * Server illustrator API the Vector panel syncs through: every procedure
 * the panel calls, named as in the illustrator router, with input/output
 * types projected from that router. The client registers the
 * tRPC-backed implementation; the plugin never imports the client,
 * the auth client or the router type (multipackage dependency
 * direction, issue #319).
 */
export type VectorProcedureTypes = VectorProcedureTypesPart01 &
  VectorProcedureTypesPart02 &
  VectorProcedureTypesPart03 &
  VectorProcedureTypesPart04;

export type VectorInputs = {
  [K in keyof VectorProcedureTypes]: VectorProcedureTypes[K]['input'];
};

export type VectorOutputs = {
  [K in keyof VectorProcedureTypes]: VectorProcedureTypes[K]['output'];
};

type QueryInput<Input> = Input extends void
  ? (input?: Input, options?: { enabled?: boolean; staleTime?: number }) => never
  : undefined extends Input
    ? (input?: Input, options?: { enabled?: boolean; staleTime?: number }) => never
    : (input: Input, options?: { enabled?: boolean; staleTime?: number }) => never;

export interface VectorQueryProcedure<Input, Output> {
  queryOptions: (
    ...args: Parameters<QueryInput<Input>>
  ) => UseQueryOptions<Output, Error, Output, readonly unknown[]>;
  queryKey: (input?: Input) => readonly unknown[];
}

export interface VectorMutationProcedure<Input, Output> {
  mutationOptions: (options?: {
    onSuccess?: (data: Output, variables: Input) => unknown;
    onError?: (error: { message: string }, variables: Input) => unknown;
  }) => UseMutationOptions<Output, Error, Input>;
}

export type VectorTrpc = {
  illustrator: {
    [K in keyof VectorProcedureTypes]: VectorProcedureTypes[K]['kind'] extends 'query'
      ? VectorQueryProcedure<VectorProcedureTypes[K]['input'], VectorProcedureTypes[K]['output']>
      : VectorMutationProcedure<
          VectorProcedureTypes[K]['input'],
          VectorProcedureTypes[K]['output']
        >;
  };
};

export type VectorClient = {
  illustrator: {
    [K in keyof VectorProcedureTypes]: VectorProcedureTypes[K]['kind'] extends 'query'
      ? {
          query: (
            input: VectorProcedureTypes[K]['input'],
          ) => Promise<VectorProcedureTypes[K]['output']>;
        }
      : {
          mutate: (
            input: VectorProcedureTypes[K]['input'],
          ) => Promise<VectorProcedureTypes[K]['output']>;
        };
  };
};

/**
 * The client shell's half of the Vector panel, registered by the
 * client before the panel loads (store/register-vector-host):
 * session and the server illustrator API. Every member has a signed-out /
 * unregistered default, so the panel degrades before registration
 * and core boots with the plugin absent.
 */
export interface VectorHost {
  useTrpc: () => VectorTrpc;
  useClient: () => VectorClient;
  translate: (key: string, options?: Record<string, unknown>) => string;
}
