import { cadHostState } from '@dockflow/lib/components/cad/cad-host/cad-host-state';
import type { CadHost } from '@dockflow/lib/components/cad/cad-host/cad-host-types';

/** The registered cad host, or the signed-out/local-only defaults. */
export function getCadHost(): CadHost {
  return cadHostState.host;
}
