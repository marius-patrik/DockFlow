import { definePlugin } from '@dockflow/lib/plugin';

/**
 * Browser plugin server entry (Cordis plan, issue #570): the server
 * procedures stay in the server router delegating to plugin
 * functions; this entry is the lifecycle handle the generated plugin
 * index enables and disables. Catalogue projection
 * (panels/commands/settings) rides the kernel-services row; until
 * then apply registers no contributions and core boots with the
 * plugin absent.
 */
export default definePlugin({
  name: 'browser',
  apply: () => undefined,
});
