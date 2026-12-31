import {
  type BrowserCommandPayload,
  respondToCredentialsRequest,
  sendBrowserCommand,
} from '@dockflow/plugin-browser/functions/browser-bridge';
import type {
  KeychainApi,
  KeychainClient,
  KeychainClientMutation,
  KeychainClientQuery,
  KeychainMutationProcedure,
  KeychainQueryProcedure,
} from '@dockflow/plugin-keychain/components/keychain-host/keychain-host-types';
import { registerKeychainHost } from '@dockflow/plugin-keychain/components/keychain-host/register-keychain-host';
import { useMemo } from 'react';
import { useSession } from '@/lib/auth-client';
import { findBrowserFrameByIframe } from '@/lib/find-browser-frame-by-iframe';
import { findBrowserFrameBySource } from '@/lib/find-browser-frame-by-source';
import { type RouterOutputs, useTRPC, useTRPCClient } from '@/lib/trpc';
import './register-shell-host';

/**
 * Register the client shell as the Keychain plugin's host (session,
 * tRPC service-keys API, imperative vault/items/hibp/shares client,
 * Browser-panel bridge + frame registry): the Keychain panel lives
 * in @dockflow/plugin-keychain and imports @dockflow/lib directly,
 * never the client. Imported by the panel registry and the shell
 * bridge/share loaders before the plugin module, so registration
 * happens before it renders.
 *
 * The adapters below hand the plugin the real tRPC procedures, so
 * queryOptions/mutationOptions/pathFilter keep the shell's cache
 * keys. The compile-time checks assert every declared procedure
 * name against the real router's keychain namespaces, so router
 * drift fails typecheck here instead of at runtime. Answers are the
 * server's own shapes; the plugin declares the fields it reads, so
 * the adapters cast each procedure once.
 */
type Keychain = RouterOutputs['keychain'];
type DeclaredApi = KeychainApi['keychain'];
type DeclaredClient = KeychainClient['keychain'];

// Every declared procedure exists on the router, namespace by namespace.
type NamesCheck<DeclaredNs, RouterNs> = keyof DeclaredNs extends keyof RouterNs ? true : never;
const procedureChecks: [
  NamesCheck<Omit<DeclaredApi['serviceKeys'], 'pathFilter'>, Keychain['serviceKeys']>,
  NamesCheck<DeclaredClient['vault'], Keychain['vault']>,
  NamesCheck<DeclaredClient['items'], Keychain['items']>,
  NamesCheck<DeclaredClient['hibp'], Keychain['hibp']>,
  NamesCheck<DeclaredClient['shares'], Keychain['shares']>,
] = Array.from({ length: 5 }, () => true) as never;

// Referenced so the checks above are never tree-shaken out of typecheck.
void procedureChecks;

function query<I, O>(procedure: unknown): KeychainQueryProcedure<I, O> {
  return procedure as KeychainQueryProcedure<I, O>;
}

function mutation<I, O>(procedure: unknown): KeychainMutationProcedure<I, O> {
  return procedure as KeychainMutationProcedure<I, O>;
}

function clientQuery<I, O>(procedure: unknown): KeychainClientQuery<I, O> {
  return procedure as KeychainClientQuery<I, O>;
}

function clientMutation<I, O>(procedure: unknown): KeychainClientMutation<I, O> {
  return procedure as KeychainClientMutation<I, O>;
}

/**
 * The keychain host contract carries autofill `fields` as unknown[];
 * the browser bridge requires typed autofill fields. Narrow at this
 * boundary: entries without a string value never reach the page.
 */
function toBrowserCommandPayload(
  payload: (Record<string, unknown> & { fields?: unknown[] }) | undefined,
): BrowserCommandPayload {
  if (!payload) return {};
  const { fields, ...rest } = payload;
  if (!fields) return rest;
  const typedFields = fields.flatMap((field) => {
    if (!field || typeof field !== 'object') return [];
    const record = field as Record<string, unknown>;
    if (typeof record.value !== 'string') return [];
    return [
      {
        value: record.value,
        ...(typeof record.selector === 'string' ? { selector: record.selector } : {}),
        ...(typeof record.autocomplete === 'string' ? { autocomplete: record.autocomplete } : {}),
        ...(typeof record.name === 'string' ? { name: record.name } : {}),
        ...(typeof record.type === 'string' ? { type: record.type } : {}),
      },
    ];
  });
  return { ...rest, fields: typedFields };
}

registerKeychainHost({
  useSession: () => {
    const { data, isPending } = useSession();
    return { data: data ?? null, isPending };
  },
  useKeychainApi: () => {
    const trpc = useTRPC();
    return useMemo<KeychainApi>(
      () => ({
        keychain: {
          serviceKeys: {
            pathFilter: () => trpc.keychain.serviceKeys.pathFilter(),
            list: query(trpc.keychain.serviceKeys.list),
            set: mutation(trpc.keychain.serviceKeys.set),
            remove: mutation(trpc.keychain.serviceKeys.remove),
            scrobbleAuthStart: mutation(trpc.keychain.serviceKeys.scrobbleAuthStart),
            scrobbleAuthFinish: mutation(trpc.keychain.serviceKeys.scrobbleAuthFinish),
            test: mutation(trpc.keychain.serviceKeys.test),
          },
        },
      }),
      [trpc],
    );
  },
  useKeychainClient: () => {
    const client = useTRPCClient();
    return useMemo<KeychainClient>(
      () => ({
        keychain: {
          vault: {
            get: clientQuery(client.keychain.vault.get),
            create: clientMutation(client.keychain.vault.create),
            updateWrapped: clientMutation(client.keychain.vault.updateWrapped),
            delete: clientMutation(client.keychain.vault.delete),
          },
          items: {
            list: clientQuery(client.keychain.items.list),
            create: clientMutation(client.keychain.items.create),
            update: clientMutation(client.keychain.items.update),
            restore: clientMutation(client.keychain.items.restore),
            trash: clientMutation(client.keychain.items.trash),
            deleteForever: clientMutation(client.keychain.items.deleteForever),
            bulkCreate: clientMutation(client.keychain.items.bulkCreate),
            emptyTrash: clientMutation(client.keychain.items.emptyTrash),
          },
          hibp: {
            range: clientQuery(client.keychain.hibp.range),
          },
          shares: {
            list: clientQuery(client.keychain.shares.list),
            create: clientMutation(client.keychain.shares.create),
            revoke: clientMutation(client.keychain.shares.revoke),
            redeem: clientMutation(client.keychain.shares.redeem),
          },
        },
      }),
      [client],
    );
  },
  sendBrowserCommand: (iframe, command, payload, timeoutMs) =>
    sendBrowserCommand(iframe, command, toBrowserCommandPayload(payload), timeoutMs),
  respondToCredentialsRequest: (iframe, id, outcome) => {
    respondToCredentialsRequest(iframe, id, outcome);
  },
  findBrowserFrameBySource: (source) => findBrowserFrameBySource(source),
  findBrowserFrameByIframe: (iframe) => findBrowserFrameByIframe(iframe),
});
