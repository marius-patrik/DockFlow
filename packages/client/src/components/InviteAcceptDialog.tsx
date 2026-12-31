import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { captureInviteFromUrl } from '@/lib/invite-link/capture-invite-from-url';
import { clearPendingInviteToken } from '@/lib/invite-link/clear-pending-invite-token';
import { useTRPC } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';

/**
 * Invite link landing (PLAN row 61): capture `?invite=` on load,
 * open sign-in when signed out (the auth dialog claims the invite
 * for sign-up admission), and offer accept/decline once signed in.
 * Declining keeps the token for this tab session; accepting clears
 * it. An unusable invite is reported once and cleared.
 */
export function InviteAcceptDialog() {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const setAuthDialogOpen = useAppStore((state) => state.setAuthDialogOpen);
  const [token, setToken] = useState<string | null>(null);
  const [declined, setDeclined] = useState(false);

  useEffect(() => {
    setToken(captureInviteFromUrl());
  }, []);

  useEffect(() => {
    if (token && !session) setAuthDialogOpen(true);
  }, [token, session, setAuthDialogOpen]);

  const preview = useQuery({
    ...trpc.workspaces.invitePreview.queryOptions({ token: token ?? '' }),
    enabled: Boolean(token && session),
  });

  const accept = useMutation(
    trpc.workspaces.acceptInvite.mutationOptions({
      onSuccess: (result) => {
        clearPendingInviteToken();
        setToken(null);
        fireAndForget(
          'invalidate workspaces queries',
          queryClient.invalidateQueries(trpc.workspaces.pathFilter()),
        );
        toast.add({
          title: result.alreadyMember
            ? t('workspaces.alreadyMember', {
                workspace: result.name ?? t('invite.workspaceFallback'),
              })
            : t('invite.joined', { workspace: result.name ?? t('invite.workspaceFallback') }),
        });
      },
      onError: (error) => toast.add({ title: error.message }),
    }),
  );

  const open = Boolean(token && session && !declined && preview.data);
  const data = preview.data;
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setDeclined(true);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('invite.acceptTitle')}</DialogTitle>
          <DialogDescription>
            {data?.usable
              ? data.workspaceName
                ? t('invite.acceptBody', {
                    inviter: data.inviterName ?? t('invite.inviterFallback'),
                    workspace: data.workspaceName,
                    role: t(`workspaces.roles.${data.role ?? 'member'}`),
                  })
                : t('invite.acceptGeneric', {
                    role: t(`workspaces.roles.${data.role ?? 'member'}`),
                  })
              : t('invite.invalid', { reason: data?.rejection ?? 'not-found' })}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            variant="ghost"
            onClick={() => {
              if (!data?.usable) {
                clearPendingInviteToken();
                setToken(null);
              }
              setDeclined(true);
            }}
          >
            {t('invite.decline')}
          </Button>
          {data?.usable && token ? (
            <Button disabled={accept.isPending} onClick={() => accept.mutate({ token })}>
              {t('invite.accept')}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
