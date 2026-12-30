import { Button } from '@dockflow/lib/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@dockflow/lib/components/ui/dialog';
import { toast } from '@dockflow/lib/components/ui/toast';
import { requestConfirm } from '@dockflow/lib/confirm/request-confirm';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RotateCcw, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { getExplorerHost } from './explorer-host/get-explorer-host';

/**
 * Node trash (database.md §11): every file-like kind registered in
 * `nodes` shares this bin. Restore surfaces the server's named
 * name-conflict refusal as a readable error and keeps the row
 * trashed; delete-forever and empty-trash confirm first, then purge
 * with the full server cascade. Retention days come from the server
 * (`DOCKFLOW_NODE_TRASH_RETENTION_DAYS`), never hardcoded here.
 */
export function NodeTrashDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t, i18n } = useTranslation();
  const trpc = getExplorerHost().useExplorerApi();
  const queryClient = useQueryClient();
  const trash = useQuery({ ...trpc.nodes.trashList.queryOptions(), enabled: open });
  const invalidate = () => queryClient.invalidateQueries(trpc.nodes.trashList.queryFilter());
  const onError = (error: { message: string }) =>
    toast.add({ title: t('nodeTrash.failed'), description: error.message });

  const restore = useMutation(
    trpc.nodes.restore.mutationOptions({
      onSuccess: async (result, variables) => {
        const item = trash.data?.items.find((row) => row.id === variables.nodeId);
        if (result.restored) {
          toast.add({
            type: 'success',
            title: t('nodeTrash.restored', { name: item?.name ?? '' }),
          });
        } else if (result.reason === 'name-conflict') {
          toast.add({
            title: t('nodeTrash.restoreConflictTitle'),
            description: t('nodeTrash.restoreConflict', { name: item?.name ?? '' }),
          });
        } else {
          toast.add({ title: t('nodeTrash.notTrashed') });
        }
        await invalidate();
      },
      onError,
    }),
  );
  const purge = useMutation(
    trpc.nodes.purge.mutationOptions({
      onSuccess: async () => {
        toast.add({ type: 'success', title: t('nodeTrash.purged') });
        await invalidate();
      },
      onError,
    }),
  );
  const purgeAll = useMutation(
    trpc.nodes.purgeAll.mutationOptions({
      onSuccess: async (result) => {
        toast.add({
          type: 'success',
          title: t('nodeTrash.emptied', { count: result.nodes }),
        });
        await invalidate();
      },
      onError,
    }),
  );

  const items = trash.data?.items ?? [];
  const dateFormat = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('nodeTrash.title')}</DialogTitle>
          <DialogDescription>
            {t('nodeTrash.description', { days: trash.data?.retentionDays ?? 30 })}
          </DialogDescription>
        </DialogHeader>
        {trash.isPending ? (
          <div className="text-sm text-muted-foreground">{t('nodeTrash.loading')}</div>
        ) : trash.isError ? (
          <div className="flex items-center justify-between gap-2">
            <div className="text-sm text-destructive">{trash.error.message}</div>
            <Button variant="outline" size="sm" onClick={() => void trash.refetch()}>
              {t('nodeTrash.retry')}
            </Button>
          </div>
        ) : items.length === 0 ? (
          <div className="text-sm text-muted-foreground">{t('nodeTrash.empty')}</div>
        ) : (
          <ul className="flex max-h-80 flex-col gap-1 overflow-y-auto">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 hover:bg-[color-mix(in_srgb,var(--highlight-fill)_10%,transparent)]"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm">{item.name || t('nodeTrash.untitled')}</div>
                  <div className="truncate text-xs text-muted-foreground">
                    {t(`nodeTrash.kind.${item.kind}`, { defaultValue: item.kind })}
                    {' · '}
                    {t('nodeTrash.trashedOn', {
                      date: dateFormat.format(new Date(item.deletedAt)),
                    })}
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={restore.isPending}
                  onClick={() => restore.mutate({ nodeId: item.id })}
                >
                  <RotateCcw className="size-3.5" />
                  {t('nodeTrash.restore')}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={purge.isPending}
                  onClick={async () => {
                    const confirmed = await requestConfirm({
                      title: t('nodeTrash.purgeTitle', { name: item.name }),
                      description: t('nodeTrash.purgeDescription'),
                      actionLabel: t('nodeTrash.purgeAction'),
                      destructive: true,
                    });
                    if (confirmed) purge.mutate({ nodeId: item.id });
                  }}
                >
                  <Trash2 className="size-3.5" />
                  {t('nodeTrash.purgeAction')}
                </Button>
              </li>
            ))}
          </ul>
        )}
        <DialogFooter>
          {items.length > 0 ? (
            <Button
              variant="destructive"
              disabled={purgeAll.isPending}
              onClick={async () => {
                const confirmed = await requestConfirm({
                  title: t('nodeTrash.emptyTitle'),
                  description: t('nodeTrash.emptyDescription', { count: items.length }),
                  actionLabel: t('nodeTrash.emptyAction'),
                  destructive: true,
                });
                if (confirmed) purgeAll.mutate();
              }}
            >
              {t('nodeTrash.emptyAction')}
            </Button>
          ) : null}
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('nodeTrash.close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
