import { useSession } from '@/lib/auth-client';
import { makeContextItem } from '@/lib/context-bus';
import { openPanel } from '@/lib/layout';
import { useTRPC, useTRPCClient } from '@/lib/trpc';
import './music-host-wire-check';
import './register-shell-host';
import type {
  MusicApi,
  MusicClient,
} from '@dockflow/plugin-music/components/music-host/music-host-types';
import { registerMusicHost } from '@dockflow/plugin-music/components/music-host/register-music-host';
import { sendItemsToComposer } from '../lib/send-items-to-composer';

/**
 * Client glue for the music plugin host (issue #319): registers the real
 * session, `music` tRPC procedures, panel navigation and composer bridge
 * into the plugin before the panel/sidebar/status chunk loads.
 *
 * The declared plugin wire shapes are asserted against the real router
 * input/output types in ./music-host-wire-check.
 */
registerMusicHost({
  useSession: () => {
    const session = useSession();
    return {
      data: session.data?.user
        ? {
            user: {
              id: session.data.user.id,
              email: session.data.user.email,
              name: session.data.user.name,
            },
          }
        : null,
      isPending: session.isPending,
    };
  },
  useMusicApi: () => useTRPC().music as unknown as MusicApi,
  useMusicClient: () => useTRPCClient().music as unknown as MusicClient,
  openPanel: (panelId) => openPanel(panelId as Parameters<typeof openPanel>[0]),
  sendToComposer: (item) => {
    sendItemsToComposer([
      makeContextItem({
        kind: 'text',
        label: item.label,
        source: { panelId: 'music', targetType: item.targetType },
        body: item.body,
      }),
    ]);
  },
});
