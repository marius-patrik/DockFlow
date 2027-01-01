import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { useTRPC } from '@/lib/trpc';

/**
 * Host switcher (account menu by default; shell element `host-switcher`
 * placeable in any bar instead):
 * one button + menu for the SSH host every host-bound feature follows
 * (.agents/requirements/ssh-hosts.md). Local is the built-in default; the menu's
 * Manage item configures hosts: add/edit/delete/test, and the
 * account's own SSH identity (config import + keys).
 */
export function useHosts() {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const list = useQuery({ ...trpc.hosts.list.queryOptions(), enabled: Boolean(session) });
  const invalidate = () => {
    fireAndForget(
      'invalidate hosts queries',
      queryClient.invalidateQueries(trpc.hosts.pathFilter()),
    );
  };
  const setActive = useMutation(
    trpc.hosts.setActive.mutationOptions({
      onSuccess: (_data, variables) => {
        invalidate();
        // Host-bound surfaces refetch against the new host.
        void queryClient.invalidateQueries();
        const host = list.data?.hosts.find((entry) => entry.id === variables.hostId);
        toast.add({ title: t('hosts.switched', { name: host?.name ?? 'Local' }) });
      },
      onError: (error) => toast.add({ title: error.message }),
    }),
  );
  return { t, session, list, setActive };
}
