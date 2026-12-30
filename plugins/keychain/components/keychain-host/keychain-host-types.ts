import type { UseMutationOptions, UseQueryOptions } from '@tanstack/react-query';
import type {
  KeychainShareRecord,
  KeychainShareStatus,
} from '../../functions/keychain-sharing/keychain-share';
import type { VaultItemRecord, VaultRecord } from '../../functions/keychain-types';
import type { ServiceKeyService } from '../../functions/service-keys/service-key-types';

/** Signed-in user the keychain panel's account-scoped state needs. */
export interface KeychainSession {
  user: { id: string; name?: string | null; email?: string | null };
}

/**
 * One server query procedure the panel calls through React Query:
 * the client registers the real tRPC procedure, whose queryOptions /
 * queryKey / queryFilter keep the cache keys identical to the
 * shell's. Output shapes are declared here for the fields the panel
 * reads; the client glue asserts every declared procedure name
 * against the real router, so drift fails typecheck at
 * registration, never at runtime.
 */
export interface KeychainQueryProcedure<Input, Output> {
  queryOptions: (...args: Input extends void ? [] : [input: Input]) => UseQueryOptions<
    Output,
    Error,
    Output,
    readonly unknown[]
  > & {
    queryKey: readonly unknown[];
  };
  queryKey: (...args: Input extends void ? [] : [input?: Partial<Input>]) => readonly unknown[];
  queryFilter: (...args: Input extends void ? [] : [input?: Partial<Input>]) => {
    queryKey: readonly unknown[];
  };
}

/** One server mutation procedure, same registration contract as queries. */
export interface KeychainMutationProcedure<Input, Output> {
  mutationOptions: (
    options?: UseMutationOptions<Output, Error, Input>,
  ) => UseMutationOptions<Output, Error, Input>;
}

/** Namespace invalidation filter (trpc.keychain.serviceKeys.pathFilter()). */
export interface KeychainPathFilter {
  pathFilter: () => { queryKey: readonly unknown[] };
}

/**
 * Imperative mutation/query input: the server procedure's own
 * options object (ciphertext payloads, item metadata, share limits),
 * named per procedure in the router; the client glue asserts each
 * procedure exists.
 */
export type KeychainInput = Record<string, unknown>;

/** One imperative server query (client.keychain.<ns>.<name>.query). */
export interface KeychainClientQuery<Input, Output> {
  query: (...args: Input extends void ? [] : [input: Input]) => Promise<Output>;
}

/** One imperative server mutation (client.keychain.<ns>.<name>.mutate). */
export interface KeychainClientMutation<Input, Output> {
  mutate: (...args: Input extends void ? [] : [input: Input]) => Promise<Output>;
}

/** serviceKeys.list entry: status + hint, never the stored value. */
export interface ServiceKeyStatus {
  service: ServiceKeyService;
  configured: boolean;
  connected: boolean;
  hint: string | null;
  config: Record<string, unknown>;
  updatedAt: string | null;
}

/** serviceKeys.scrobbleAuthStart answer. */
export interface ScrobbleAuthStartAnswer {
  token: string;
  authUrl: string;
}

/** serviceKeys.test answer. */
export interface ServiceKeyTestAnswer {
  ok: boolean;
  message: string;
}

/** items.bulkCreate answer. */
export interface BulkCreateAnswer {
  created: number;
}

/** hibp.range answer: the k-anonymity range body. */
export interface HibpRangeAnswer {
  body: string;
}

/** shares.list entry: the share record plus its derived status. */
export interface KeychainShareListItem extends KeychainShareRecord {
  status: KeychainShareStatus;
}

/** shares.redeem answer: ciphertext plus recipient-facing metadata. */
export interface ShareRedeemAnswer {
  itemId: string;
  title: string;
  encryptedPayload: string;
  expiresAt: string;
  viewsRemaining: number | null;
}

/**
 * Server service-keys API the Keychain panel syncs through React
 * Query: the list query and the set/remove/auth/test mutations,
 * named as in the keychain router's serviceKeys namespace. The
 * client registers the tRPC-backed implementation; the plugin never
 * imports the client, the auth client or the router type
 * (multipackage dependency direction).
 */
export interface KeychainApi {
  keychain: {
    serviceKeys: KeychainPathFilter & {
      list: KeychainQueryProcedure<void, ServiceKeyStatus[]>;
      set: KeychainMutationProcedure<KeychainInput, unknown>;
      remove: KeychainMutationProcedure<KeychainInput, unknown>;
      scrobbleAuthStart: KeychainMutationProcedure<KeychainInput, ScrobbleAuthStartAnswer>;
      scrobbleAuthFinish: KeychainMutationProcedure<KeychainInput, unknown>;
      test: KeychainMutationProcedure<KeychainInput, ServiceKeyTestAnswer>;
    };
  };
}

/**
 * Imperative tRPC client half: vault/items/hibp/shares procedures
 * the panel, bridge host and share-redeem host call directly
 * (4 vault, 8 items, 1 hibp, 4 shares), named as in the router.
 */
export interface KeychainClient {
  keychain: {
    vault: {
      get: KeychainClientQuery<void, VaultRecord | null>;
      create: KeychainClientMutation<KeychainInput, VaultRecord>;
      updateWrapped: KeychainClientMutation<KeychainInput, VaultRecord>;
      delete: KeychainClientMutation<void, unknown>;
    };
    items: {
      list: KeychainClientQuery<
        { cursor?: string; limit?: number } | undefined,
        { items: VaultItemRecord[]; nextCursor: string | null }
      >;
      create: KeychainClientMutation<KeychainInput, VaultItemRecord>;
      update: KeychainClientMutation<KeychainInput, VaultItemRecord>;
      restore: KeychainClientMutation<KeychainInput, VaultItemRecord>;
      trash: KeychainClientMutation<KeychainInput, VaultItemRecord>;
      deleteForever: KeychainClientMutation<KeychainInput, unknown>;
      bulkCreate: KeychainClientMutation<KeychainInput, BulkCreateAnswer>;
      emptyTrash: KeychainClientMutation<void, unknown>;
    };
    hibp: {
      range: KeychainClientQuery<{ prefix: string }, HibpRangeAnswer>;
    };
    shares: {
      list: KeychainClientQuery<
        { cursor?: string; limit?: number } | undefined,
        { items: KeychainShareListItem[]; nextCursor: string | null }
      >;
      create: KeychainClientMutation<KeychainInput, KeychainShareRecord>;
      revoke: KeychainClientMutation<KeychainInput, unknown>;
      redeem: KeychainClientMutation<{ token: string }, ShareRedeemAnswer>;
    };
  };
}

/** A live Browser-panel iframe resolved from the shell registry. */
export interface RegisteredBrowserFrame {
  tabId: string;
  iframe: HTMLIFrameElement;
  /** Panel-known current navigated URL (authoritative page identity). */
  url: string;
}

/**
 * The client shell's half of the Keychain panel, registered by the
 * client before the panel/bridge/share hosts load
 * (store/register-keychain-host): session, the server service-keys
 * API above, the imperative vault/items/hibp/shares client and the
 * Browser-panel bridge + frame registry the bridge host binds page
 * requests through. Shell components (AppSearchInput, Tip,
 * FormErrorSummary, NumericInput, PanelStates, ui) and shell
 * functions (account mirror, clipboard, confirm, context target,
 * keybindings, omnibar, settings, toolbar) live in @dockflow/lib
 * and are imported directly; the active panel comes from the lib
 * shell host. Every member has a signed-out / local-only default,
 * so the panel degrades before/without registration (core boots
 * with the plugin absent).
 */
export interface KeychainHost {
  useSession: () => { data: KeychainSession | null | undefined; isPending: boolean };
  useKeychainApi: () => KeychainApi;
  useKeychainClient: () => KeychainClient;
  /** Send a bridge command to a proxied Browser-panel document. */
  sendBrowserCommand: <T = unknown>(
    iframe: HTMLIFrameElement | null,
    command: string,
    payload?: Record<string, unknown> & {
      fields?: Array<{
        selector?: string;
        autocomplete?: string;
        name?: string | undefined;
        type?: string | undefined;
        value: string;
      }>;
    },
    timeoutMs?: number,
  ) => Promise<T | null>;
  /** Answer a 'credentials-request' event from a proxied document. */
  respondToCredentialsRequest: (
    iframe: HTMLIFrameElement | null,
    id: string,
    outcome: { result?: unknown; error?: { name: string; message: string } | undefined },
  ) => void;
  /** Resolve a MessageEvent source to its registered frame, or null. */
  findBrowserFrameBySource: (source: MessageEventSource | null) => RegisteredBrowserFrame | null;
  /** Resolve a relayed iframe element to its registered frame, or null. */
  findBrowserFrameByIframe: (
    iframe: HTMLIFrameElement | null | undefined,
  ) => RegisteredBrowserFrame | null;
}
