import type { ImageProcedureTypesPart01 } from '@dockflow/lib/components/image/image-host/image-procedure-types-part-01';
import type { ImageProcedureTypesPart02 } from '@dockflow/lib/components/image/image-host/image-procedure-types-part-02';
import type { ImageProcedureTypesPart03 } from '@dockflow/lib/components/image/image-host/image-procedure-types-part-03';
import type { ImageProcedureTypesPart04 } from '@dockflow/lib/components/image/image-host/image-procedure-types-part-04';
import type { ImageProcedureTypesPart05 } from '@dockflow/lib/components/image/image-host/image-procedure-types-part-05';
import type { ImageProcedureTypesPart06 } from '@dockflow/lib/components/image/image-host/image-procedure-types-part-06';
import type { ImageProcedureTypesPart07 } from '@dockflow/lib/components/image/image-host/image-procedure-types-part-07';
import type { ImageProcedureTypesPart08 } from '@dockflow/lib/components/image/image-host/image-procedure-types-part-08';
import type { ImageProcedureTypesPart09 } from '@dockflow/lib/components/image/image-host/image-procedure-types-part-09';
import type { ImageProcedureTypesPart10 } from '@dockflow/lib/components/image/image-host/image-procedure-types-part-10';
import type { ImageProcedureTypesPart11 } from '@dockflow/lib/components/image/image-host/image-procedure-types-part-11';
import type { UseMutationOptions, UseQueryOptions } from '@tanstack/react-query';

/**
 * Server image API the Image panel syncs through: every procedure
 * the panel calls, named as in the image router, with input/output
 * types projected from that router. The client registers the
 * tRPC-backed implementation; the plugin never imports the client,
 * the auth client or the router type (multipackage dependency
 * direction, issue #319).
 */
export type ImageProcedureTypes = ImageProcedureTypesPart01 &
  ImageProcedureTypesPart02 &
  ImageProcedureTypesPart03 &
  ImageProcedureTypesPart04 &
  ImageProcedureTypesPart05 &
  ImageProcedureTypesPart06 &
  ImageProcedureTypesPart07 &
  ImageProcedureTypesPart08 &
  ImageProcedureTypesPart09 &
  ImageProcedureTypesPart10 &
  ImageProcedureTypesPart11;

export type ImageInputs = {
  [K in keyof ImageProcedureTypes]: ImageProcedureTypes[K]['input'];
};

export type ImageOutputs = {
  [K in keyof ImageProcedureTypes]: ImageProcedureTypes[K]['output'];
};

type QueryInput<Input> = Input extends void
  ? (input?: Input, options?: { enabled?: boolean; staleTime?: number }) => never
  : undefined extends Input
    ? (input?: Input, options?: { enabled?: boolean; staleTime?: number }) => never
    : (input: Input, options?: { enabled?: boolean; staleTime?: number }) => never;

export interface ImageQueryProcedure<Input, Output> {
  queryOptions: (
    ...args: Parameters<QueryInput<Input>>
  ) => UseQueryOptions<Output, Error, Output, readonly unknown[]>;
  queryKey: (input?: Input) => readonly unknown[];
}

export interface ImageMutationProcedure<Input, Output> {
  mutationOptions: (options?: {
    onSuccess?: (data: Output, variables: Input) => unknown;
    onError?: (error: { message: string }, variables: Input) => unknown;
  }) => UseMutationOptions<Output, Error, Input>;
}

export type ImageTrpc = {
  image: {
    [K in keyof ImageProcedureTypes]: ImageProcedureTypes[K]['kind'] extends 'query'
      ? ImageQueryProcedure<ImageProcedureTypes[K]['input'], ImageProcedureTypes[K]['output']>
      : ImageMutationProcedure<ImageProcedureTypes[K]['input'], ImageProcedureTypes[K]['output']>;
  };
};

export type ImageClient = {
  image: {
    [K in keyof ImageProcedureTypes]: ImageProcedureTypes[K]['kind'] extends 'query'
      ? {
          query: (
            input: ImageProcedureTypes[K]['input'],
          ) => Promise<ImageProcedureTypes[K]['output']>;
        }
      : {
          mutate: (
            input: ImageProcedureTypes[K]['input'],
          ) => Promise<ImageProcedureTypes[K]['output']>;
        };
  };
};

/** Signed-in user the Image panel gate needs. */
export interface ImageSession {
  user: { id: string; name?: string | null; email?: string | null };
}

/**
 * The client shell's half of the Image panel, registered by the
 * client before the panel loads (store/register-image-host):
 * session and the server image API. Every member has a signed-out /
 * unregistered default, so the panel degrades before registration
 * and core boots with the plugin absent.
 */
export interface ImageHost {
  useSession: () => { data: ImageSession | null | undefined };
  useTrpc: () => ImageTrpc;
  useClient: () => ImageClient;
  language: () => string;
}
