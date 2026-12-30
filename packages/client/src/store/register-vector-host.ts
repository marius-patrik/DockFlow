import { registerVectorHost } from '@dockflow/plugin-vector/components/vector-host/register-vector-host';
import i18n from '@/i18n';
import { useTRPC, useTRPCClient } from '@/lib/trpc';
import './register-shell-host';

/**
 * Register the client shell as the Vector plugin's host (tRPC
 * illustrator API, i18n translate): the panel/components live in
 * @dockflow/plugin-vector and import @dockflow/lib directly, never
 * the client. Imported by the panel registry loader before the
 * Illustrator panel module, so registration happens before it
 * renders. The real tRPC proxy/client satisfy the plugin's
 * projected procedure contract by assignability.
 */
registerVectorHost({
  useTrpc: () => useTRPC(),
  useClient: () => useTRPCClient(),
  translate: (key, options) => i18n.t(key, options),
});
