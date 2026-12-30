import { registerVectorHost } from '@dockflow/plugin-vector/components/vector-host/register-vector-host';
import type {
  VectorClient,
  VectorInputs,
  VectorTrpc,
} from '@dockflow/plugin-vector/components/vector-host/vector-host-types';
import type { AppRouter } from '@dockflow/server/trpc';
import i18n from '@/i18n';
import { useTRPC, useTRPCClient } from '@/lib/trpc';
import './register-shell-host';

/**
 * Register the client shell as the Vector plugin's host (tRPC
 * illustrator API, i18n translate): the panel/components live in
 * @dockflow/plugin-vector and import @dockflow/lib directly, never
 * the client. Imported by the panel registry loader before the
 * Illustrator panel module, so registration happens before it
 * renders. The plugin's procedure contract is projected from the
 * illustrator router; the cast at this boundary exists because
 * declaration projection normalizes optional properties
 * (`prop?: T` vs `prop: T | undefined`) under
 * exactOptionalPropertyTypes, so the real proxy/client are not
 * directly assignable even though every procedure name/input/output
 * matches. The assertion below keeps procedure names drift-checked
 * against the router; a committed projection generator with a
 * --check gate is the named follow-up (issue #319).
 */
type _VectorProceduresExist = keyof VectorInputs extends keyof AppRouter['illustrator']
  ? true
  : never;
const _vectorProceduresExist: _VectorProceduresExist = true;
void _vectorProceduresExist;
registerVectorHost({
  useTrpc: () => useTRPC() as unknown as VectorTrpc,
  useClient: () => useTRPCClient() as unknown as VectorClient,
  translate: (key, options) => (options ? i18n.t(key, options) : i18n.t(key)),
});
