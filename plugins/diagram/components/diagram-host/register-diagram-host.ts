import { diagramHostState } from './diagram-host-state';
import type { DiagramHost } from './diagram-host-types';

/** Register (merge) the client diagram host. Called by the client glue
 * before the panel module loads. */
export function registerDiagramHost(partial: Partial<DiagramHost>): void {
  diagramHostState.host = { ...diagramHostState.host, ...partial };
}
