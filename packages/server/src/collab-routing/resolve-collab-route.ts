import { parseCollabInstances } from './parse-collab-instances';
import { routeDocumentOwner } from './route-document-owner';

export interface CollabRoute {
  ownerId: string;
  /** Owner origin; empty for a single unconfigured instance. */
  ownerUrl: string;
  isLocal: boolean;
  instanceCount: number;
}

/**
 * Resolve which instance owns a document's collaboration room from
 * operator config: `DOCKFLOW_COLLAB_INSTANCES` (every instance) plus
 * `DOCKFLOW_INSTANCE_ID` (this one). Unconfigured = this instance
 * owns everything, the single-host default. A configured list that
 * does not name this instance refuses: guessing would host rooms
 * another instance also owns.
 */
export function resolveCollabRoute(
  documentId: string,
  env: Record<string, string | undefined>,
): CollabRoute {
  const instances = parseCollabInstances(env.DOCKFLOW_COLLAB_INSTANCES);
  if (instances.length === 0) {
    return {
      ownerId: env.DOCKFLOW_INSTANCE_ID ?? 'local',
      ownerUrl: '',
      isLocal: true,
      instanceCount: 1,
    };
  }
  const selfId = env.DOCKFLOW_INSTANCE_ID?.trim();
  if (!selfId || !instances.some((instance) => instance.id === selfId)) {
    throw new Error(
      'DOCKFLOW_INSTANCE_ID must name one of DOCKFLOW_COLLAB_INSTANCES when instances are configured',
    );
  }
  const owner = routeDocumentOwner(documentId, instances);
  return {
    ownerId: owner.id,
    ownerUrl: owner.url,
    isLocal: owner.id === selfId,
    instanceCount: instances.length,
  };
}
