import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { Button } from '@dockflow/lib/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@dockflow/lib/components/ui/dialog';
import { Input } from '@dockflow/lib/components/ui/input';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { toast } from '@dockflow/lib/components/ui/toast';
import { requestConfirm } from '@dockflow/lib/confirm/request-confirm';
import { firstFormErrorFieldId } from '@dockflow/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import { confirmDestructiveEnabled } from '@dockflow/lib/settings';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getRemoteHost } from './remote-host/get-remote-host';

/**
 * Per-account SSH identity (PLAN row 25): the account's own ssh
 * config and keys on this server. Config import takes the account's
 * pasted config text — the server account's ~/.ssh is never read.
 * Private keys are generated server-side into the account SSH home
 * and never returned; only public keys are shown/copied.
 */
export function SshIdentitySettings() {
  const { t } = useTranslation();
  const trpc = getRemoteHost().useRemoteApi();
  const queryClient = useQueryClient();
  const config = useQuery(trpc.hosts.sshConfig.queryOptions());
  const keys = useQuery(trpc.hosts.sshKeys.queryOptions());
  const [configText, setConfigText] = useState('');
  const [keyName, setKeyName] = useState('');
  const [importSubmitted, setImportSubmitted] = useState(false);
  const [keySubmitted, setKeySubmitted] = useState(false);
  const importErrors = importSubmitted
    ? validateRequiredText(
        [{ fieldId: 'ssh-identity-config', label: t('sshIdentity.config'), value: configText }],
        t('formFieldRequired'),
      )
    : [];
  const keyErrors = keySubmitted
    ? validateRequiredText(
        [{ fieldId: 'ssh-identity-key-name', label: t('sshIdentity.keyName'), value: keyName }],
        t('formFieldRequired'),
      )
    : [];

  useEffect(() => {
    if (config.data) setConfigText(config.data.configText);
  }, [config.data]);

  const invalidate = () => {
    fireAndForget(
      'invalidate hosts queries',
      queryClient.invalidateQueries(trpc.hosts.pathFilter()),
    );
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
        setKeySubmitted(false);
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
      <FormErrorSummary errors={importErrors} />
      <label htmlFor="ssh-identity-config" className="grid min-w-0 gap-1 text-xs">
        <span>
          {t('sshIdentity.config')}
          <RequiredMark />
        </span>
        <Textarea
          id="ssh-identity-config"
          aria-label={t('sshIdentity.config')}
          aria-required
          aria-invalid={importErrors.length > 0 || undefined}
          aria-describedby={importErrors.length > 0 ? 'ssh-identity-config-error' : undefined}
          placeholder={t('sshIdentity.configPlaceholder')}
          value={configText}
          onChange={(event) => setConfigText(event.target.value)}
          rows={6}
          className="w-full min-w-0 font-mono text-xs"
        />
        {importErrors[0] ? (
          <span id="ssh-identity-config-error" className="text-destructive">
            {importErrors[0].message}
          </span>
        ) : null}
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
          disabled={importConfig.isPending}
          onClick={() => {
            setImportSubmitted(true);
            const errors = validateRequiredText(
              [
                {
                  fieldId: 'ssh-identity-config',
                  label: t('sshIdentity.config'),
                  value: configText,
                },
              ],
              t('formFieldRequired'),
            );
            const first = firstFormErrorFieldId(errors);
            if (first) {
              focusFormField(first);
              return;
            }
            importConfig.mutate({ configText });
          }}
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
                      fireAndForget(
                        'copy ssh public key',
                        navigator.clipboard.writeText(key.publicKey as string),
                      );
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
        <FormErrorSummary errors={keyErrors} />
        <div className="flex items-end gap-2">
          <label htmlFor="ssh-identity-key-name" className="grid min-w-0 flex-1 gap-1 text-xs">
            <span>
              {t('sshIdentity.keyName')}
              <RequiredMark />
            </span>
            <Input
              id="ssh-identity-key-name"
              aria-label={t('sshIdentity.keyName')}
              aria-required
              aria-invalid={keyErrors.length > 0 || undefined}
              aria-describedby={keyErrors.length > 0 ? 'ssh-identity-key-name-error' : undefined}
              placeholder="id_work"
              value={keyName}
              onChange={(event) => setKeyName(event.target.value)}
            />
            {keyErrors[0] ? (
              <span id="ssh-identity-key-name-error" className="text-destructive">
                {keyErrors[0].message}
              </span>
            ) : null}
          </label>
          <Button
            disabled={generateKey.isPending}
            onClick={() => {
              setKeySubmitted(true);
              const errors = validateRequiredText(
                [
                  {
                    fieldId: 'ssh-identity-key-name',
                    label: t('sshIdentity.keyName'),
                    value: keyName,
                  },
                ],
                t('formFieldRequired'),
              );
              const first = firstFormErrorFieldId(errors);
              if (first) {
                focusFormField(first);
                return;
              }
              generateKey.mutate({ name: keyName.trim() });
            }}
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
  const trpc = getRemoteHost().useRemoteApi();
  const queryClient = useQueryClient();
  const [configText, setConfigText] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const errors = submitted
    ? validateRequiredText(
        [
          {
            fieldId: 'ssh-identity-import-config',
            label: t('sshIdentity.config'),
            value: configText,
          },
        ],
        t('formFieldRequired'),
      )
    : [];
  const importConfig = useMutation(
    trpc.hosts.importSshConfig.mutationOptions({
      onSuccess: (result) => {
        fireAndForget(
          'invalidate hosts queries',
          queryClient.invalidateQueries(trpc.hosts.pathFilter()),
        );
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
          <FormErrorSummary errors={errors} />
          <label htmlFor="ssh-identity-import-config" className="grid min-w-0 gap-1 text-xs">
            <span>
              {t('sshIdentity.config')}
              <RequiredMark />
            </span>
            <Textarea
              id="ssh-identity-import-config"
              aria-label={t('sshIdentity.config')}
              aria-required
              aria-invalid={errors.length > 0 || undefined}
              aria-describedby={errors.length > 0 ? 'ssh-identity-import-config-error' : undefined}
              placeholder={t('sshIdentity.configPlaceholder')}
              value={configText}
              onChange={(event) => setConfigText(event.target.value)}
              rows={10}
              className="w-full min-w-0 font-mono text-xs"
            />
            {errors[0] ? (
              <span id="ssh-identity-import-config-error" className="text-destructive">
                {errors[0].message}
              </span>
            ) : null}
          </label>
        </div>
        <DialogFooter>
          <Button
            disabled={importConfig.isPending}
            onClick={() => {
              setSubmitted(true);
              const nextErrors = validateRequiredText(
                [
                  {
                    fieldId: 'ssh-identity-import-config',
                    label: t('sshIdentity.config'),
                    value: configText,
                  },
                ],
                t('formFieldRequired'),
              );
              const first = firstFormErrorFieldId(nextErrors);
              if (first) {
                focusFormField(first);
                return;
              }
              importConfig.mutate({ configText });
            }}
          >
            {t('sshIdentity.importConfig')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
