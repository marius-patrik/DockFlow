import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PanelError, PanelLoading } from '@/components/PanelStates';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/components/ui/toast';
import { useTRPC } from '@/lib/trpc';

/**
 * Settings → Host access (owner/admin): flip `user.host_access` per
 * account; the owner also sets account roles (owner/admin/member),
 * promoting another account transfers ownership. Server enforces.
 */
export function HostAccessAdmin() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const users = useQuery(trpc.admin.users.queryOptions());
  const setHostAccess = useMutation(
    trpc.admin.setHostAccess.mutationOptions({
      onSuccess: () => {
        void queryClient.invalidateQueries({ queryKey: trpc.admin.users.queryKey() });
        void queryClient.invalidateQueries({ queryKey: trpc.admin.status.queryKey() });
      },
      onError: (error) => toast.add({ title: error.message }),
    }),
  );

  const setRole = useMutation(
    trpc.admin.setRole.mutationOptions({
      onSuccess: () => {
        void queryClient.invalidateQueries({ queryKey: trpc.admin.users.queryKey() });
        void queryClient.invalidateQueries({ queryKey: trpc.admin.status.queryKey() });
      },
      onError: (error) => toast.add({ title: error.message }),
    }),
  );

  if (users.isPending) return <PanelLoading layout="list" label="Loading accounts…" />;
  if (users.isError) {
    return (
      <PanelError
        title="Could not load accounts"
        error={users.error}
        onRetry={() => void users.refetch()}
      />
    );
  }

  return (
    <div className="mx-auto box-border w-full min-w-0 max-w-3xl space-y-4 px-6 pt-5 pb-10">
      <div>
        <h2 className="text-base font-medium">Host access</h2>
        <p className="text-sm text-muted-foreground">
          Host access lets an account touch this machine: terminal, files, git, database writes, ACP
          agents and destructive MCP tools. Registration is open; new accounts start as members
          without it. Promoting another account to Owner transfers ownership.
        </p>
      </div>
      <ul className="divide-y divide-border rounded-lg border border-border">
        {users.data.map((account) => (
          <li key={account.id} className="flex items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{account.name}</p>
              <p className="truncate text-sm text-muted-foreground">{account.email}</p>
            </div>
            <select
              aria-label={`Role for ${account.email}`}
              className="h-8 rounded-md border border-border bg-background px-2 text-sm"
              disabled={setRole.isPending}
              value={account.role}
              onChange={(event) =>
                setRole.mutate({
                  userId: account.id,
                  role: event.target.value as 'owner' | 'admin' | 'member',
                })
              }
            >
              <option value="owner">Owner</option>
              <option value="admin">Admin</option>
              <option value="member">Member</option>
            </select>
            <Switch
              aria-label={`Host access for ${account.email}`}
              checked={account.hostAccess}
              disabled={setHostAccess.isPending}
              onCheckedChange={(checked) =>
                setHostAccess.mutate({ userId: account.id, hostAccess: checked })
              }
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
