import { useQuery } from '@tanstack/react-query';
import { useSession } from '@/lib/auth-client';
import { PANEL_IDS, type PanelId } from '@/lib/layout';
import { useTRPC } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';

export function usePinnedApps() {
  const trpc = useTRPC();
  const { data: session } = useSession();
  const activePanelId = useAppStore((state) => state.activePanelId);
  const panelIds = useAppStore((state) => state.panelIds);
  const pinnedPanels = useAppStore((state) => state.pinnedPanels);
  const panelMru = useAppStore((state) => state.panelMru);
  const gitStatus = useQuery({
    ...trpc.git.status.queryOptions(),
    enabled: Boolean(session),
  });
  const unread = useQuery({
    ...trpc.integrations.githubUnreadNotificationCount.queryOptions(),
    enabled: Boolean(session),
    refetchInterval: 60_000,
    retry: false,
  });
  const githubUnreadCount = unread.data?.count ?? 0;
  const changedCount = gitStatus.data
    ? gitStatus.data.staged.length +
      gitStatus.data.unstaged.length +
      gitStatus.data.untracked.length
    : 0;
  const pinned = pinnedPanels.filter((id): id is PanelId =>
    (PANEL_IDS as readonly string[]).includes(id),
  );
  return {
    activePanelId,
    panelIds,
    panelMru,
    pinnedPanels,
    pinned,
    changedCount,
    githubUnreadCount,
  };
}
