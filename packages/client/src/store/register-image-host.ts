import type {
  ImageClient,
  ImageInputs,
  ImageTrpc,
} from '@dockflow/plugin-image/components/image-host/image-host-types';
import { registerImageHost } from '@dockflow/plugin-image/components/image-host/register-image-host';
import type { AppRouter } from '@dockflow/server/trpc';
import i18n from '@/i18n';
import { useSession } from '@/lib/auth-client';
import { useTRPC, useTRPCClient } from '@/lib/trpc';
import './register-shell-host';

/**
 * Register the client shell as the Image plugin's host (session, tRPC
 * image API): the panel/components live in @dockflow/plugin-image and
 * import @dockflow/lib directly, never the client. Imported by the
 * panel registry loader before the Image panel module, so
 * registration happens before it renders. The plugin's procedure
 * contract is projected from the image router; the cast at this
 * boundary exists because declaration projection normalizes optional
 * properties (`prop?: T` vs `prop: T | undefined`) under
 * exactOptionalPropertyTypes, so the real proxy/client are not
 * directly assignable even though every procedure name/input/output
 * matches. The assertion below keeps procedure names drift-checked
 * against the router; a committed projection generator with a
 * --check gate is the named follow-up (issue #319).
 */
type _ImageProceduresExist = keyof ImageInputs extends keyof AppRouter['image'] ? true : never;
const _imageProceduresExist: _ImageProceduresExist = true;
void _imageProceduresExist;
registerImageHost({
  useSession: () => {
    const { data } = useSession();
    return { data: data ?? null };
  },
  useTrpc: () => useTRPC() as unknown as ImageTrpc,
  useClient: () => useTRPCClient() as unknown as ImageClient,
  language: () => i18n.language,
});
