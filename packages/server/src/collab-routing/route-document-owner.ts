import { hashRoutingKey } from './hash-routing-key';

/** One collaboration-capable server instance (database.md §22). */
export interface CollabInstance {
  id: string;
  /** Public origin clients reach this instance at, no trailing slash. */
  url: string;
  /** Relative share of documents; defaults to 1. */
  weight: number;
}

/**
 * Sticky document owner by weighted rendezvous (highest-random-weight)
 * hashing on the document/node id: every instance independently picks
 * the same owner, a document stays on its owner while membership is
 * unchanged, and adding/removing one instance remaps only the
 * documents that instance owned or wins — never the whole set.
 * Presence stays on the owner's websocket room only.
 */
export function routeDocumentOwner(
  documentId: string,
  instances: readonly CollabInstance[],
): CollabInstance {
  if (!documentId.trim()) throw new Error('documentId required for collaboration routing');
  if (instances.length === 0) throw new Error('no collaboration instances configured');
  let owner = instances[0] as CollabInstance;
  let best = Number.POSITIVE_INFINITY;
  for (const instance of instances) {
    // u in (0, 1); -ln(u)/weight is the weighted rendezvous score,
    // lowest wins, ties break on instance id for total determinism.
    const u = (hashRoutingKey(`${instance.id}\0${documentId}`) + 1) / 4294967297;
    const score = -Math.log(u) / instance.weight;
    if (score < best || (score === best && instance.id < owner.id)) {
      best = score;
      owner = instance;
    }
  }
  return owner;
}
