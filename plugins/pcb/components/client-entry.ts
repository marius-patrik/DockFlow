import { definePlugin } from '@dockflow/lib/plugin';

/**
 * PCB plugin client entry (Cordis plan D4, issue #319): the manifest
 * projects this module into the generated client index, and the
 * client plugin host enables it in load order when the plugin is
 * enabled. Strangler state: the panel still mounts through the
 * shell panel registry (lazy KicadPanel behind the registered PCB
 * host), so apply registers no kernel contributions yet — kernel
 * panel/command services do not exist to register into. Enabling
 * and disabling this entry is the lifecycle proof; core boots with
 * the plugin absent or disabled, and the panel loader is the only
 * shell reference.
 */
export default definePlugin({
  name: 'pcb',
  apply: () => {},
});
