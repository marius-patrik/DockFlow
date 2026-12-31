import { pcbHostState } from './pcb-host-state';
import type { PcbHost } from './pcb-host-types';

/** Register (merge) the client PCB host. Called by the client glue
 * before the PCB panel module loads. */
export function registerPcbHost(partial: Partial<PcbHost>): void {
  pcbHostState.host = { ...pcbHostState.host, ...partial };
}
