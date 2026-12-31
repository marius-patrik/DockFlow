import { useTRPC } from '@dockflow/lib/trpc';
import { useQuery } from '@tanstack/react-query';
import { Pin } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** Pinned/pinnable items with the no-mutation state stated plainly. */
export function PinnedItemsNote({ login }: { login: string }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const pinned = useQuery(trpc.integrations.githubPinnedItems.queryOptions({ login, org: false }));
  if (!pinned.data) return null;
  return (
    <p className="flex items-start gap-1.5 px-3 py-1 text-xs text-muted-foreground">
      <Pin className="mt-0.5 size-3.5 shrink-0" />
      <span>
        {t('repository.discovery.pinnedSummary', {
          pinned: pinned.data.pinned.length,
          remaining: pinned.data.remaining,
          pinnable: pinned.data.pinnable.length,
        })}{' '}
        {pinned.data.note}
      </span>
    </p>
  );
}
