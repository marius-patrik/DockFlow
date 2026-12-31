import { definePlugin } from '@dockflow/lib/plugin';

/**
 * Preferences plugin client entry (Cordis plan, issue #570): the panel
 * itself loads through the panel registry host registration; this
 * entry is the lifecycle handle the generated plugin index enables
 * and disables. Catalogue projection (panels/commands/settings)
 * rides the kernel-services row; until then apply registers no
 * contributions and core boots with the plugin absent.
 */
export default definePlugin({
  name: 'preferences',
  apply: () => undefined,
});
