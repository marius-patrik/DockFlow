import { registerImageHost } from '@dockflow/plugin-image/components/image-host/register-image-host';
import i18n from '@/i18n';
import { useSession } from '@/lib/auth-client';
import { useTRPC, useTRPCClient } from '@/lib/trpc';
import './register-shell-host';

/**
 * Register the client shell as the Image plugin's host (session, tRPC
 * image API): the panel/components live in @dockflow/plugin-image and
 * import @dockflow/lib directly, never the client. Imported by the
 * panel registry loader before the Image panel module, so
 * registration happens before it renders. The real tRPC proxy/client
 * satisfy the plugin's projected procedure contract by assignability.
 */
registerImageHost({
  useSession: () => {
    const { data } = useSession();
    return { data: data ?? null };
  },
  useTrpc: () => useTRPC(),
  useClient: () => useTRPCClient(),
  language: () => i18n.language,
});
