import { definePlugin } from '@dockflow/lib/plugin';

/**
 * Music plugin client entry (issue #319, row 52). Strangler stage: the
 * panel/sidebar/status surfaces still mount through the shell registries
 * (lazy chunk + typed music-host registry), so there is no kernel panel
 * service to register into yet; this entry is the lifecycle/manifest
 * projection the generated plugin index composes. When the kernel exposes
 * panel/sidebar/status contribution services, registration moves here.
 */
export default definePlugin({
  name: 'music',
  apply: () => {},
});
