import { Alert, AlertDescription, AlertTitle } from '@dockflow/lib/components/ui/alert';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { Label } from '@dockflow/lib/components/ui/label';
import { HonestProgress } from '@dockflow/lib/components/ui/progress';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StrengthMeter } from './fields';
import { Key, LockKeyhole, ShieldCheck } from './icon';

/**
 * Vault lock screen: create (first run), unlock, or recovery-key unlock.
 * After creation the recovery key is shown exactly once and must be
 * acknowledged before entering the vault.
 */
export function LockScreen({
  hasVault,
  busy,
  progress,
  error,
  recoveryKeyToSave,
  onCreate,
  onUnlock,
  onRecoveryUnlock,
  onRecoverySaved,
}: {
  hasVault: boolean;
  busy: boolean;
  /** Argon2id progress 0–1 while deriving, null when idle. */
  progress: number | null;
  error: string;
  recoveryKeyToSave: string | null;
  onCreate: (password: string) => void;
  onUnlock: (password: string) => void;
  onRecoveryUnlock: (recoveryKey: string) => void;
  onRecoverySaved: () => void;
}) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<'password' | 'recovery'>('password');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [recoveryKey, setRecoveryKey] = useState('');
  const [savedChecked, setSavedChecked] = useState(false);

  if (recoveryKeyToSave) {
    return (
      <div className="flex h-full items-center justify-center overflow-y-auto p-4">
        <div className="flex w-full max-w-md flex-col gap-4">
          <div className="flex flex-col items-center gap-2 text-center">
            <ShieldCheck className="size-9" />
            <h2 className="text-lg font-semibold">
              {t('keychain.recovery.saveTitle', { defaultValue: 'Save your recovery key' })}
            </h2>
            <p className="text-sm text-muted-foreground">
              {t('keychain.recovery.saveDescription', {
                defaultValue:
                  'This is the only way back in if you forget your vault password. It is shown once — store it somewhere safe, offline.',
              })}
            </p>
          </div>
          <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-center font-mono text-base tracking-wider break-all select-all">
            {recoveryKeyToSave}
          </p>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={savedChecked}
              onChange={(event) => setSavedChecked(event.target.checked)}
            />
            {t('keychain.recovery.savedConfirm', {
              defaultValue: 'I saved my recovery key somewhere safe',
            })}
          </label>
          <Button disabled={!savedChecked} onClick={onRecoverySaved}>
            {t('keychain.recovery.continue', { defaultValue: 'Open vault' })}
          </Button>
        </div>
      </div>
    );
  }

  const creating = !hasVault;
  const mismatch = creating && confirm.length > 0 && password !== confirm;
  const canSubmit =
    !busy &&
    (mode === 'recovery'
      ? recoveryKey.trim().length >= 32
      : password.length >= (creating ? 10 : 1) && (!creating || password === confirm));

  return (
    <div className="flex h-full items-center justify-center overflow-y-auto p-4">
      <form
        className="flex w-full max-w-sm flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!canSubmit) return;
          if (mode === 'recovery') onRecoveryUnlock(recoveryKey);
          else if (creating) onCreate(password);
          else onUnlock(password);
        }}
      >
        <div className="flex flex-col items-center gap-2 text-center">
          <LockKeyhole className="size-9" />
          <h2 className="text-lg font-semibold">
            {creating
              ? t('keychain.create.title', { defaultValue: 'Create your vault' })
              : t('keychain.unlock.title', { defaultValue: 'Vault locked' })}
          </h2>
          <p className="text-sm text-muted-foreground">
            {creating
              ? t('keychain.create.description', {
                  defaultValue:
                    'Choose a vault password. Everything is encrypted on this device; the server only stores ciphertext and cannot recover it for you.',
                })
              : t('keychain.unlock.description', {
                  defaultValue: 'Enter your vault password to decrypt your items.',
                })}
          </p>
        </div>

        {error ? (
          <Alert variant="destructive">
            <AlertTitle>{t('keychain.error', { defaultValue: 'Something went wrong' })}</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        {mode === 'password' ? (
          <>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="keychain-password">
                {t('keychain.password', { defaultValue: 'Vault password' })}
              </Label>
              <Input
                id="keychain-password"
                type="password"
                autoFocus
                autoComplete={creating ? 'new-password' : 'current-password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
              {creating ? <StrengthMeter password={password} /> : null}
              {creating && password.length > 0 && password.length < 10 ? (
                <p className="text-xs text-destructive">
                  {t('keychain.create.tooShort', {
                    defaultValue: 'Use at least 10 characters.',
                  })}
                </p>
              ) : null}
            </div>
            {creating ? (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="keychain-password-confirm">
                  {t('keychain.create.confirm', { defaultValue: 'Confirm password' })}
                </Label>
                <Input
                  id="keychain-password-confirm"
                  type="password"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                />
                {mismatch ? (
                  <p className="text-xs text-destructive">
                    {t('keychain.create.mismatch', { defaultValue: 'Passwords do not match.' })}
                  </p>
                ) : null}
              </div>
            ) : null}
          </>
        ) : (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="keychain-recovery">
              {t('keychain.recovery.key', { defaultValue: 'Recovery key' })}
            </Label>
            <Input
              id="keychain-recovery"
              autoFocus
              autoComplete="off"
              placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"
              className="font-mono text-sm"
              value={recoveryKey}
              onChange={(event) => setRecoveryKey(event.target.value)}
            />
          </div>
        )}

        {progress !== null ? (
          <HonestProgress
            done={Math.round(progress * 100)}
            total={100}
            stage={t('keychain.working', { defaultValue: 'Working…' })}
          />
        ) : null}

        <Button type="submit" disabled={!canSubmit}>
          <Key className="size-4" />
          {busy
            ? t('keychain.working', { defaultValue: 'Working…' })
            : creating
              ? t('keychain.create.submit', { defaultValue: 'Create vault' })
              : mode === 'recovery'
                ? t('keychain.recovery.submit', { defaultValue: 'Unlock with recovery key' })
                : t('keychain.unlock.submit', { defaultValue: 'Unlock' })}
        </Button>

        {hasVault ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setMode(mode === 'password' ? 'recovery' : 'password')}
          >
            {mode === 'password'
              ? t('keychain.recovery.useInstead', {
                  defaultValue: 'Forgot password? Use recovery key',
                })
              : t('keychain.recovery.usePassword', { defaultValue: 'Use vault password instead' })}
          </Button>
        ) : null}
      </form>
    </div>
  );
}
