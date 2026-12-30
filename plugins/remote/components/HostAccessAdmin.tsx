import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { PanelError, PanelLoading } from '@dockflow/lib/components/PanelStates';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/components/ui/toast';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { requestConfirm } from '@/lib/confirm/request-confirm';
import { fetchAllKeysetPages } from '@/lib/fetch-all-keyset-pages';
import { confirmDestructiveEnabled } from '@/lib/settings';
import { useTRPC, useTRPCClient } from '@/lib/trpc';
} from '@dockflow/lib/components/ui/select';
import { Switch } from '@dockflow/lib/components/ui/switch';
import { toast } from '@dockflow/lib/components/ui/toast';
import { requestConfirm } from '@dockflow/lib/confirm/request-confirm';
import { confirmDestructiveEnabled } from '@dockflow/lib/settings';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getRemoteHost } from './remote-host/get-remote-host';

type AccountRole = 'owner' | 'admin' | 'member';

/**
 * Preferences → Host access (owner/admin): flip `user.host_access`
 * per account; the owner also assigns account roles
 * (owner/admin/member) explicitly, and promoting another account to
 * owner transfers ownership after confirmation. Admins see roles
 * read-only and cannot change their own or the owner's host access.
 * The server enforces every rule; this surface mirrors it so no
 * control is offered that would only fail.
 */
export function HostAccessAdmin() {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const client = useTRPCClient();
  const trpc = getRemoteHost().useRemoteApi();
  const queryClient = useQueryClient();
  const status = useQuery(trpc.admin.status.queryOptions());
  const users = useQuery({
    queryKey: trpc.admin.users.queryKey(),
    queryFn: () =>
      fetchAllKeysetPages((cursor) =>
        client.admin.users.query({ limit: 50, ...(cursor ? { cursor } : {}) }),
      ),
  });
  const invalidate = () => {
    fireAndForget(
      'invalidate admin users queries',
      queryClient.invalidateQueries({ queryKey: trpc.admin.users.queryKey() }),
    );
    fireAndForget(
      'invalidate admin status queries',
      queryClient.invalidateQueries({ queryKey: trpc.admin.status.queryKey() }),
    );
  };
  const setHostAccess = useMutation(
    trpc.admin.setHostAccess.mutationOptions({
      onSuccess: invalidate,
      onError: (error) => toast.add({ title: error.message }),
    }),
  );
  const setRole = useMutation(
    trpc.admin.setRole.mutationOptions({
      onSuccess: invalidate,
      onError: (error) => toast.add({ title: error.message }),
    }),
  );

  if (users.isPending || status.isPending) {
    return <PanelLoading label={t('hostAccessAdmin.loading')} />;
  }
  if (users.isError) {
    return (
      <PanelError
        title={t('hostAccessAdmin.loadError')}
        error={users.error}
        onRetry={() => void users.refetch()}
      />
    );
  }

  const isOwner = status.data?.role === 'owner';
  const changeRole = async (account: { id: string; email: string }, role: AccountRole) => {
    if (role === 'owner' && confirmDestructiveEnabled()) {
      const confirmed = await requestConfirm({
        title: t('hostAccessAdmin.transferTitle', { email: account.email }),
        description: t('hostAccessAdmin.transferDescription'),
        actionLabel: t('hostAccessAdmin.transferAction'),
        cancelLabel: t('hostAccessAdmin.transferCancel'),
        destructive: true,
      });
      if (!confirmed) return;
    }
    setRole.mutate({ userId: account.id, role });
  };

  return (
    <div className="box-border w-full min-w-0 max-w-3xl space-y-4 px-6 pt-5 pb-10">
      <div>
        <h2 className="text-base font-medium">{t('hostAccessAdmin.title')}</h2>
        <p className="text-sm text-muted-foreground">{t('hostAccessAdmin.description')}</p>
      </div>
      <ul className="divide-y divide-border rounded-lg border border-border">
        {users.data.map((account) => {
          const role = account.role as AccountRole;
          return (
            <li key={account.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{account.name}</p>
                <p className="truncate text-sm text-muted-foreground">{account.email}</p>
              </div>
              {isOwner ? (
                <Select
                  value={role}
                  disabled={setRole.isPending}
                  onValueChange={(next) => next && void changeRole(account, next as AccountRole)}
                >
                  <SelectTrigger
                    aria-label={t('hostAccessAdmin.roleFor', { email: account.email })}
                    className="w-32"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="owner">{t('hostAccessAdmin.roles.owner')}</SelectItem>
                    <SelectItem value="admin">{t('hostAccessAdmin.roles.admin')}</SelectItem>
                    <SelectItem value="member">{t('hostAccessAdmin.roles.member')}</SelectItem>
                  </SelectContent>
                </Select>
              ) : (
                <span className="w-32 text-sm text-muted-foreground">
                  {t(`hostAccessAdmin.roles.${role}`)}
                </span>
              )}
              <Switch
                aria-label={t('hostAccessAdmin.hostAccessFor', { email: account.email })}
                checked={account.hostAccess}
                disabled={
                  setHostAccess.isPending ||
                  (!isOwner && (account.id === status.data?.userId || role === 'owner'))
                }
                onCheckedChange={(checked) =>
                  setHostAccess.mutate({ userId: account.id, hostAccess: checked })
                }
              />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
