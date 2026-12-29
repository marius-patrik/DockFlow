import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { requestConfirm } from '@/lib/confirm/request-confirm';
import { confirmDestructiveEnabled } from '@/lib/settings';
import { useTRPC } from '@/lib/trpc';

/**
 * Per-account SSH identity (PLAN row 25): the account's own ssh
 * config and keys on this server. Config import takes the account's
 * pasted config text — the server account's ~/.ssh is never read.
 * Private keys are generated server-side into the account SSH home
 * and never returned; only public keys are shown/copied.
 */
export function SshIdentitySettings() {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const config = useQuery(trpc.hosts.sshConfig.queryOptions());
  const keys = useQuery(trpc.hosts.sshKeys.queryOptions());
  const [configText, setConfigText] = useState('');
  const [keyName, setKeyName] = useState('');

  useEffect(() => {
    if (config.data) setConfigText(config.data.configText);
  }, [config.data]);

  const invalidate = () => {
    void queryClient.invalidateQueries(trpc.hosts.pathFilter());
  };
  const onError = (error: { message: string }) => toast.add({ title: error.message });

  const saveConfig = useMutation(
    trpc.hosts.setSshConfig.mutationOptions({
      onSuccess: () => {
        invalidate();
        toast.add({ title: t('sshIdentity.configSaved') });
      },
      onError,
    }),
  );
  const importConfig = useMutation(
    trpc.hosts.importSshConfig.mutationOptions({
      onSuccess: (result) => {
        invalidate();
        toast.add({ title: t('sshIdentity.imported', { count: result.imported }) });
      },
      onError,
    }),
  );
  const generateKey = useMutation(
    trpc.hosts.generateSshKey.mutationOptions({
      onSuccess: () => {
        invalidate();
        setKeyName('');
      },
      onError,
    }),
  );
  const deleteKey = useMutation(
    trpc.hosts.deleteSshKey.mutationOptions({ onSuccess: invalidate, onError }),
  );

  const removeKey = async (name: string) => {
    if (confirmDestructiveEnabled()) {
      const confirmed = await requestConfirm({
        title: t('sshIdentity.deleteKeyTitle', { name }),
        description: t('sshIdentity.deleteKeyDescription'),
        actionLabel: t('sshIdentity.deleteKey'),
        destructive: true,
      });
      if (!confirmed) return;
    }
    deleteKey.mutate({ name });
  };

  return (
    <div className="grid min-w-0 gap-3">
      <div>
        <h3 className="text-sm font-medium">{t('sshIdentity.title')}</h3>
        <p className="text-sm text-muted-foreground">{t('sshIdentity.description')}</p>
      </div>
      <label htmlFor="ssh-identity-config" className="grid min-w-0 gap-1 text-xs">
        {t('sshIdentity.config')}
        <Textarea
          id="ssh-identity-config"
          aria-label={t('sshIdentity.config')}
          placeholder={t('sshIdentity.configPlaceholder')}
          value={configText}
          onChange={(event) => setConfigText(event.target.value)}
          rows={6}
          className="w-full min-w-0 font-mono text-xs"
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          disabled={saveConfig.isPending}
          onClick={() => saveConfig.mutate({ configText })}
        >
          {t('sshIdentity.saveConfig')}
        </Button>
        <Button
          variant="outline"
          disabled={importConfig.isPending || !configText.trim()}
          onClick={() => importConfig.mutate({ configText })}
        >
          {t('sshIdentity.importConfig')}
        </Button>
      </div>
      <div className="grid gap-2">
        <h4 className="text-sm font-medium">{t('sshIdentity.keys')}</h4>
        {(keys.data?.keys ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('sshIdentity.noKeys')}</p>
        ) : (
          <ul className="grid gap-1">
            {(keys.data?.keys ?? []).map((key) => (
              <li key={key.name} className="flex items-center gap-2 text-sm">
                <span className="min-w-0 flex-1 truncate font-mono text-xs">{key.name}</span>
                {key.publicKey ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      void navigator.clipboard.writeText(key.publicKey as string);
                      toast.add({ title: t('sshIdentity.publicKeyCopied') });
                    }}
                  >
                    {t('sshIdentity.copyPublicKey')}
                  </Button>
                ) : null}
                <Button variant="ghost" size="sm" onClick={() => void removeKey(key.name)}>
                  {t('sshIdentity.deleteKey')}
                </Button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex gap-2">
          <Input
            className="min-w-0 flex-1"
            aria-label={t('sshIdentity.keyName')}
            placeholder="id_work"
            value={keyName}
            onChange={(event) => setKeyName(event.target.value)}
          />
          <Button
            disabled={generateKey.isPending || !keyName.trim()}
            onClick={() => generateKey.mutate({ name: keyName.trim() })}
          >
            {t('sshIdentity.generateKey')}
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Paste-your-config import dialog, shared by Remote and host management. */
export function SshConfigImportDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [configText, setConfigText] = useState('');
  const importConfig = useMutation(
    trpc.hosts.importSshConfig.mutationOptions({
      onSuccess: (result) => {
        void queryClient.invalidateQueries(trpc.hosts.pathFilter());
        toast.add({ title: t('sshIdentity.imported', { count: result.imported }) });
        onOpenChange(false);
      },
      onError: (error) => toast.add({ title: error.message }),
    }),
  );
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('hosts.importConfig')}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-2">
          <p className="text-sm text-muted-foreground">{t('sshIdentity.description')}</p>
          <Textarea
            aria-label={t('sshIdentity.config')}
            placeholder={t('sshIdentity.configPlaceholder')}
            value={configText}
            onChange={(event) => setConfigText(event.target.value)}
            rows={10}
            className="w-full min-w-0 font-mono text-xs"
          />
        </div>
        <DialogFooter>
          <Button
            disabled={importConfig.isPending || !configText.trim()}
            onClick={() => importConfig.mutate({ configText })}
          >
            {t('sshIdentity.importConfig')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
