import { diagramHostState } from './diagram-host-state';
import type { DiagramHost } from './diagram-host-types';

/** The registered diagram host, or the local-only defaults. */
export function getDiagramHost(): DiagramHost {
  return diagramHostState.host;
}
