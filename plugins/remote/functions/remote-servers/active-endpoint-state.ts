import type { RemoteServerEntry } from '@dockflow/lib/remote-servers/remote-server-types';

/** Shared mutable endpoint state for the split active-endpoint units. */
export const activeEndpointState = {
  active: null as RemoteServerEntry | null,
  epoch: 0,
  listeners: new Set<() => void>(),
  teardownHandlers: new Set<() => void>(),
};
