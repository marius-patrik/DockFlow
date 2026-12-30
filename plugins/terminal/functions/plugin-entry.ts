import { definePlugin } from '@dockflow/lib/plugin';

/**
 * Terminal plugin server entry (Cordis plan, issue #570): the PTY
 * WebSocket (`/api/terminal`) and host shell resolution stay in
 * packages/server (node-pty/ssh boundary) for this strangler step;
 * this entry is the lifecycle handle the generated plugin index
 * enables and disables. Server procedure registration projection
 * rides the kernel-services row; until then apply registers no
 * contributions and core boots with the plugin absent.
 */
export default definePlugin({
  name: 'terminal',
  apply: () => undefined,
});
