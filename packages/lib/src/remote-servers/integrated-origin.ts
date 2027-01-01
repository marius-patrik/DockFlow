/**
 * Integrated builds (issue #1900) bundle their server and pair with it
 * locally and automatically: the build injects the loopback origin,
 * and the endpoint layer starts pointed at it. Brainless builds
 * inject nothing and pair with a user-configured, persisted remote
 * API base from the remote-server registry.
 */
declare const __DOCKFLOW_INTEGRATED_ORIGIN__: string | undefined;

export const INTEGRATED_ORIGIN: string | null =
  typeof __DOCKFLOW_INTEGRATED_ORIGIN__ === 'string' && __DOCKFLOW_INTEGRATED_ORIGIN__
    ? __DOCKFLOW_INTEGRATED_ORIGIN__
    : null;
