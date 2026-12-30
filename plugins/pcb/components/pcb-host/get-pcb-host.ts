import { pcbHostState } from './pcb-host-state';
import type { PcbHost } from './pcb-host-types';

/** The registered PCB host, or the signed-out/local-only defaults. */
export function getPcbHost(): PcbHost {
  return pcbHostState.host;
}
