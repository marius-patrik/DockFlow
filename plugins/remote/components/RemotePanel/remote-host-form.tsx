import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { firstFormErrorFieldId } from '@dockflow/lib/form-errors/first-form-error-field-id';
import type { HostAuthMethod } from '@dockflow/lib/host-types';
import { validateHostDraft } from '@dockflow/lib/validate-host-draft';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { SshConfigImportDialog } from '../SshIdentitySettings';
import type { useRemotePanel } from './use-remote-panel';

/**
 * Add-SSH-host form (TODO row 53, UX §18): visible labels with
 * required marks, inline + summary errors and focus-to-first-error
 * through the shared host-draft validator — the Remote copy of this
 * form previously sat on a silently disabled Add button and turned
 * an invalid port into 22 without saying so.
 */
export function RemoteHostForm({ core }: { core: ReturnType<typeof useRemotePanel> }) {
  const {
    t,
    hostName,
    setHostName,
    hostAddress,
    setHostAddress,
    hostUser,
    setHostUser,
    hostPort,
    setHostPort,
    hostAuth,
    setHostAuth,
    hostCredentialItem,
    setHostCredentialItem,
    vaultItems,
    vaultStatus,
    createHost,
  } = core;
  const [importOpen, setImportOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const draft = {
    name: hostName,
    hostname: hostAddress,
    port: hostPort,
    prefix: 'remote-host',
    authMethod: hostAuth,
    credentialItemId: hostCredentialItem,
  };
  const messages = {
    required: t('formFieldRequired'),
    portRange: t('formPortRange'),
    labels: {
      name: t('hosts.name'),
      hostname: t('hosts.hostname'),
      port: t('hosts.port'),
      credentialItem: t('hosts.credentialItem'),
    },
  };
  const errors = submitted ? validateHostDraft(draft, messages) : [];
  const errorFor = (key: string) =>
    errors.find((error) => error.fieldId === `remote-host-${key}`)?.message;
  return (
    <>
      <FormErrorSummary errors={errors} />
      <div className="flex flex-wrap items-end gap-2">
        {(
          [
            ['name', t('hosts.name'), hostName, setHostName, 'w-36', true],
            ['hostname', t('hosts.hostname'), hostAddress, setHostAddress, 'w-52', true],
            ['username', t('hosts.username'), hostUser, setHostUser, 'w-32', false],
            ['port', t('hosts.port'), hostPort, setHostPort, 'w-20', true],
          ] as const
        ).map(([key, label, value, setter, width, required]) => {
          const error = key === 'username' ? undefined : errorFor(key);
          return (
            <label key={key} htmlFor={`remote-host-${key}`} className="grid gap-1 text-xs">
              <span>
                {label}
                {required ? <RequiredMark /> : null}
              </span>
              <Input
                id={`remote-host-${key}`}
                value={value}
                onChange={(e) => setter(e.target.value)}
                placeholder={label}
                aria-required={required || undefined}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `remote-host-${key}-error` : undefined}
                className={width}
                inputMode={key === 'port' ? 'numeric' : undefined}
              />
              {error ? (
                <span id={`remote-host-${key}-error`} className="text-destructive">
                  {error}
                </span>
              ) : null}
            </label>
          );
        })}
        <label htmlFor="remote-host-auth" className="grid gap-1 text-xs">
          <span>{t('hosts.authMethod')}</span>
          <ChoiceSelect
            id="remote-host-auth"
            value={hostAuth}
            onValueChange={(e) => setHostAuth(e as HostAuthMethod)}
            className="h-9 rounded-md border bg-transparent px-2 text-sm"
          >
            <option value="agent">{t('hosts.authAgent')}</option>
            <option value="identity-file">{t('hosts.authIdentityFile')}</option>
            <option value="keychain-key">{t('hosts.authKeychainKey')}</option>
            <option value="keychain-password">{t('hosts.authKeychainPassword')}</option>
          </ChoiceSelect>
        </label>
        {hostAuth.startsWith('keychain') ? (
          <label htmlFor="remote-host-credential" className="grid gap-1 text-xs">
            <span>
              {t('hosts.credentialItem')}
              <RequiredMark />
            </span>
            <ChoiceSelect
              id="remote-host-credential"
              value={hostCredentialItem}
              onValueChange={(e) => setHostCredentialItem(e)}
              aria-required
              aria-invalid={errorFor('credential') ? true : undefined}
              aria-describedby={errorFor('credential') ? 'remote-host-credential-error' : undefined}
              className="h-9 rounded-md border bg-transparent px-2 text-sm"
            >
              <option value="">
                {vaultStatus === 'unlocked' ? t('hosts.credentialItem') : t('hosts.unlockKeychain')}
              </option>
              {vaultItems
                .filter((i) => i.record.type === (hostAuth === 'keychain-key' ? 'key' : 'login'))
                .map((i) => (
                  <option key={i.record.id} value={i.record.id}>
                    {i.record.title}
                  </option>
                ))}
            </ChoiceSelect>
            {errorFor('credential') ? (
              <span id="remote-host-credential-error" className="text-destructive">
                {errorFor('credential')}
              </span>
            ) : null}
          </label>
        ) : null}
        <Button
          disabled={createHost.isPending}
          onClick={() => {
            setSubmitted(true);
            const first = firstFormErrorFieldId(validateHostDraft(draft, messages));
            if (first) {
              focusFormField(first);
              return;
            }
            createHost.mutate({
              name: hostName.trim(),
              hostname: hostAddress.trim(),
              username: hostUser.trim() || null,
              port: Number(hostPort),
              authMethod: hostAuth,
              credentialItemId: hostCredentialItem || null,
            });
          }}
        >
          <Plus className="size-4" /> {t('hosts.add')}
        </Button>
        <Button variant="outline" onClick={() => setImportOpen(true)}>
          {t('hosts.importConfig')}
        </Button>
        <SshConfigImportDialog open={importOpen} onOpenChange={setImportOpen} />
      </div>
    </>
  );
}
