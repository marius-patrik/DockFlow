import { cadHostState } from './cad-host-state';
import type { CadHost } from './cad-host-types';

/** The registered cad host, or the signed-out/local-only defaults. */
export function getCadHost(): CadHost {
  return cadHostState.host;
}
