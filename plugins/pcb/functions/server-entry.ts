import { definePlugin } from '@dockflow/lib/plugin';

/**
 * PCB plugin server entry (Cordis plan D4, issue #319): the manifest
 * projects this module into the generated server index, and the
 * server plugin loader enables it in load order when the plugin is
 * enabled. Strangler state: the kicad tRPC router still lives in
 * packages/server and imports this plugin's functions, so apply
 * registers no kernel contributions yet — kernel api/jobs services
 * do not exist to register into. Enabling and disabling this entry
 * is the lifecycle proof; core boots with the plugin absent or
 * disabled.
 */
export default definePlugin({
  name: 'pcb',
  apply: () => {},
});
