import { definePlugin } from '@dockflow/lib/plugin';

/**
 * Music plugin server entry (issue #319, row 52). Strangler stage: the
 * `music` tRPC procedures still live in packages/server and import this
 * package's functions; there is no kernel API service to register into
 * yet. This entry is the lifecycle/manifest projection the generated
 * plugin index composes.
 */
export default definePlugin({
  name: 'music',
  apply: () => {},
});
