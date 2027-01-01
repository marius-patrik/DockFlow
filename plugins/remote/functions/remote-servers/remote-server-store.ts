/**
 * Barrel for the client-side server registry store. The load/save
 * implementations live in their own modules
 * (load-remote-server-registry.ts / save-remote-server-registry.ts)
 * and are re-exported here so every caller derives from the one
 * canonical implementation — a second copy in this file is how a
 * poisoned native registry stayed black through one path while
 * another path repaired it (#1899).
 */
export { loadRemoteServerRegistry } from './load-remote-server-registry';
export {
  REMOTE_SERVER_REGISTRY_KEY,
  type RemoteServerStorage,
} from './remote-server-registry-key';
export { saveRemoteServerRegistry } from './save-remote-server-registry';
