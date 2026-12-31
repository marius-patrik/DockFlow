import { cadHostState } from './cad-host-state';
import type { CadHost } from './cad-host-types';

/** Register (merge) the cad host. Called by the client glue before
 * the CAD panel module loads, and by the server cad router for the
 * pcb/music helpers the functions engine calls. */
export function registerCadHost(partial: Partial<CadHost>): void {
  cadHostState.host = { ...cadHostState.host, ...partial };
}
