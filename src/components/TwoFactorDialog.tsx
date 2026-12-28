import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MultiStepProgress } from '@/components/MultiStepProgress';
import { MultiStepSummary } from '@/components/MultiStepSummary';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { passkey, twoFactor, useSession } from '@/lib/auth-client';
import { passkeyCeremonyOutcome } from '@/lib/auth-form/passkey-ceremony-outcome';
import { passkeyDeleteWarning } from '@/lib/auth-form/passkey-delete-warning';
import { passkeyEnrolReadiness } from '@/lib/auth-form/passkey-enrol-readiness';
import { flowProgress } from '@/lib/multi-step-flow/flow-progress';
import { previousStepId } from '@/lib/multi-step-flow/previous-step-id';
import { useTRPC } from '@/lib/trpc';

type Step = 'status' | 'enroll' | 'backup-codes';

/**
 * Two-factor (TOTP + backup codes) management, opened from the
 * account menu. Enrollment is password-gated, shows the QR + manual
 * secret + one-time backup codes, and only enables after a code
 * from the authenticator app verifies (docs/plans/login-2fa.md).
 */
export function TwoFactorDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const { data: session, refetch } = useSession();
  const enabled = Boolean(
    (session?.user as { twoFactorEnabled?: boolean } | undefined)?.twoFactorEnabled,
  );
  const [step, setStep] = useState<Step>('status');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [totpUri, setTotpUri] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [flowOrigin, setFlowOrigin] = useState<'enroll' | 'regenerate' | null>(null);
  const trpc = useTRPC();
  const { data: configured } = useQuery(trpc.authProviders.queryOptions());
  const passkeyReadiness = passkeyEnrolReadiness({
    configLoaded: configured !== undefined,
    serverConfigured: Boolean(configured?.passkey),
    ceremonyOrigins: configured?.passkeyOrigins ?? [],
    currentOrigin: window.location.origin,
    isSecureContext: window.isSecureContext,
    hasPublicKeyCredential: typeof PublicKeyCredential !== 'undefined',
  });
  const passkeyUi = passkeyReadiness.kind === 'ready';
  const [passkeys, setPasskeys] = useState<Array<{ id: string; name?: string | undefined }>>([]);
  const [passkeyName, setPasskeyName] = useState('');
  const [passkeyNotice, setPasskeyNotice] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const refreshPasskeys = useCallback(async () => {
    const result = await passkey.listUserPasskeys();
    if (!result.error && result.data) setPasskeys(result.data);
  }, []);
  useEffect(() => {
    if (open && passkeyUi) void refreshPasskeys();
  }, [open, passkeyUi, refreshPasskeys]);

  const addPasskey = async () => {
    setBusy(true);
    setError(null);
    setPasskeyNotice(null);
    const result = await passkey.addPasskey(
      passkeyName.trim() ? { name: passkeyName.trim() } : undefined,
    );
    setBusy(false);
    if (result.error) {
      const outcome = passkeyCeremonyOutcome(result.error, 'enrol');
      // Cancelled ceremony: silent return to the form.
      if (outcome.kind === 'failed') setError(outcome.message);
      return;
    }
    setPasskeyName('');
    await refreshPasskeys();
    setPasskeyNotice('Passkey added. Sign out and use “Sign in with a passkey” to verify it.');
  };

  const deletePasskey = async (id: string) => {
    setBusy(true);
    setError(null);
    setPasskeyNotice(null);
    setConfirmDeleteId(null);
    const result = await passkey.deletePasskey({ id });
    setBusy(false);
    if (result.error) {
      setError(result.error.message || 'Could not delete that passkey.');
      return;
    }
    await refreshPasskeys();
  };

  const secret = (() => {
    try {
      return new URL(totpUri).searchParams.get('secret') ?? '';
    } catch {
      return '';
    }
  })();

  const close = (next: boolean) => {
    if (!next) {
      setStep('status');
      setPassword('');
      setCode('');
      setTotpUri('');
      setQrDataUrl('');
      setBackupCodes([]);
      setError(null);
      setCopied(false);
      setFlowOrigin(null);
    }
    onOpenChange(next);
  };

  const fail = (message: string | undefined, fallback: string) => {
    setBusy(false);
    setError(message || fallback);
  };

  const beginEnroll = async () => {
    setBusy(true);
    setError(null);
    const result = await twoFactor.enable({ password });
    if (result.error || !result.data || result.data.method !== 'totp') {
      fail(result.error?.message, 'Could not start two-factor setup. Check your password.');
      return;
    }
    setTotpUri(result.data.totpURI);
    setBackupCodes(result.data.backupCodes);
    try {
      const QRCode = (await import('qrcode')).default;
      setQrDataUrl(await QRCode.toDataURL(result.data.totpURI, { width: 192, margin: 1 }));
    } catch {
      setQrDataUrl('');
    }
    setBusy(false);
    setFlowOrigin('enroll');
    setStep('enroll');
  };

  const confirmEnroll = async () => {
    setBusy(true);
    setError(null);
    const result = await twoFactor.verifyTotp({ code: code.trim() });
    if (result.error) {
      fail(result.error.message, 'That code was not accepted. Check the app and try again.');
      return;
    }
    setBusy(false);
    setCode('');
    setTotpUri('');
    setQrDataUrl('');
    await refetch();
    setStep('backup-codes');
  };

  const regenerate = async () => {
    setBusy(true);
    setError(null);
    const result = await twoFactor.generateBackupCodes({ password });
    if (result.error || !result.data) {
      fail(result.error?.message, 'Could not generate new backup codes. Check your password.');
      return;
    }
    setBackupCodes(result.data.backupCodes);
    setBusy(false);
    setFlowOrigin('regenerate');
    setStep('backup-codes');
  };

  const disable = async () => {
    setBusy(true);
    setError(null);
    const result = await twoFactor.disable({ password });
    if (result.error) {
      fail(result.error.message, 'Could not turn off two-factor. Check your password.');
      return;
    }
    setBusy(false);
    setPassword('');
    await refetch();
  };

  const flowSteps =
    flowOrigin === 'regenerate'
      ? [
          { id: 'status', label: t('multiStepFlow.passwordStep') },
          { id: 'backup-codes', label: t('multiStepFlow.backupCodesStep') },
        ]
      : [
          { id: 'status', label: t('multiStepFlow.passwordStep') },
          { id: 'enroll', label: t('multiStepFlow.authenticatorStep') },
          { id: 'backup-codes', label: t('multiStepFlow.backupCodesStep') },
        ];
  const progress = flowProgress(flowSteps, step);
  const showProgress = step !== 'status' || !enabled || Boolean(totpUri);
  // Back keeps every entered value (password, code, QR secret and
  // backup codes stay in state), so returning loses nothing.
  const goBack = () => {
    // Backup codes are the committed result: Back lands on status,
    // and View backup codes returns to the preserved codes.
    if (step === 'backup-codes') {
      setStep('status');
      return;
    }
    const previous = previousStepId(flowSteps, step);
    if (previous) setStep(previous as Step);
  };

  const passwordField = (
    <div className="grid gap-1.5">
      <Label htmlFor="two-factor-password">Account password</Label>
      <Input
        id="two-factor-password"
        type="password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        autoComplete="current-password"
      />
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Sign-in security</DialogTitle>
          <DialogDescription>
            {enabled
              ? 'Signing in with email and password asks for a code from your authenticator app.'
              : 'Add a second step to email sign-in: a code from an authenticator app, with backup codes if you lose it.'}
          </DialogDescription>
        </DialogHeader>

        {showProgress ? (
          <MultiStepProgress
            steps={flowSteps}
            currentId={step}
            stepOfLabel={t('multiStepFlow.stepOf', {
              current: progress.current,
              total: progress.total,
            })}
          />
        ) : null}

        {step === 'status' ? (
          <div className="grid gap-3">
            <p className="text-sm">
              Status: <span className="font-medium">{enabled ? 'On' : 'Off'}</span>
            </p>
            {passkeyReadiness.kind !== 'ready' ? (
              <div className="grid gap-2 rounded-md border p-3">
                <p className="text-sm font-medium">Passkeys</p>
                <p role="status" className="text-sm text-muted-foreground">
                  {passkeyReadiness.message}
                </p>
              </div>
            ) : (
              <div className="grid gap-2 rounded-md border p-3">
                <p className="text-sm font-medium">Passkeys</p>
                {passkeys.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No passkeys yet. Add one to sign in without a password.
                  </p>
                ) : (
                  passkeys.map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-2">
                      <span className="text-sm">{item.name || 'Passkey'}</span>
                      {confirmDeleteId === item.id ? (
                        <span className="flex items-center gap-1">
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            disabled={busy}
                            onClick={() => void deletePasskey(item.id)}
                          >
                            Confirm delete
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={busy}
                            onClick={() => setConfirmDeleteId(null)}
                          >
                            Keep
                          </Button>
                        </span>
                      ) : (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={busy}
                          onClick={() => setConfirmDeleteId(item.id)}
                        >
                          Delete
                        </Button>
                      )}
                    </div>
                  ))
                )}
                {confirmDeleteId ? (
                  <p role="alert" className="text-sm text-destructive">
                    {passkeyDeleteWarning({
                      passkeyCount: passkeys.length,
                      twoFactorEnabled: enabled,
                    })}
                  </p>
                ) : null}
                {passkeyNotice ? (
                  <p role="status" className="text-sm text-muted-foreground">
                    {passkeyNotice}
                  </p>
                ) : null}
                <div className="flex gap-2">
                  <Input
                    value={passkeyName}
                    onChange={(event) => setPasskeyName(event.target.value)}
                    placeholder="Name (optional)"
                    aria-label="Passkey name"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void addPasskey()}
                  >
                    Add passkey
                  </Button>
                </div>
              </div>
            )}
            {passwordField}
            {enabled ? (
              <MultiStepSummary
                title={t('multiStepFlow.summaryTitle')}
                rows={[
                  {
                    label: t('multiStepFlow.summaryRegenerate'),
                    value: t('multiStepFlow.summaryRegenerateValue'),
                  },
                ]}
              />
            ) : null}
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <DialogFooter className="flex-col gap-2 sm:flex-col">
              {enabled ? (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy || !password}
                    onClick={() => void regenerate()}
                  >
                    Generate new backup codes
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={busy || !password}
                    onClick={() => void disable()}
                  >
                    Turn off two-factor
                  </Button>
                </>
              ) : totpUri ? (
                <Button type="button" disabled={busy} onClick={() => setStep('enroll')}>
                  {t('multiStepFlow.continueSetup')}
                </Button>
              ) : (
                <Button
                  type="button"
                  disabled={busy || !password}
                  onClick={() => void beginEnroll()}
                >
                  {busy ? 'Working…' : 'Set up authenticator app'}
                </Button>
              )}
              {backupCodes.length > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setStep('backup-codes')}
                >
                  {t('multiStepFlow.viewBackupCodes')}
                </Button>
              ) : null}
            </DialogFooter>
          </div>
        ) : null}

        {step === 'enroll' ? (
          <div className="grid gap-3">
            <p className="text-sm text-muted-foreground">
              Scan this with your authenticator app, then enter the 6-digit code it shows.
            </p>
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="Two-factor setup QR code"
                className="mx-auto size-44 rounded-md border"
              />
            ) : null}
            {secret ? (
              <p className="break-all text-center font-mono text-xs text-muted-foreground">
                Manual key: {secret}
              </p>
            ) : null}
            <div className="grid gap-1.5">
              <Label htmlFor="two-factor-code">Authenticator code</Label>
              <Input
                id="two-factor-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
              />
            </div>
            <MultiStepSummary
              title={t('multiStepFlow.summaryTitle')}
              rows={[
                {
                  label: t('multiStepFlow.summarySignIn'),
                  value: t('multiStepFlow.summarySignInValue'),
                },
                {
                  label: t('multiStepFlow.summaryBackupCodes'),
                  value: t('multiStepFlow.summaryBackupCodesValue', {
                    count: backupCodes.length,
                  }),
                },
              ]}
            />
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={busy} onClick={goBack}>
                {t('multiStepFlow.back')}
              </Button>
              <Button
                type="button"
                disabled={busy || code.length !== 6}
                onClick={() => void confirmEnroll()}
              >
                {busy ? 'Verifying…' : 'Verify and turn on'}
              </Button>
            </DialogFooter>
          </div>
        ) : null}

        {step === 'backup-codes' ? (
          <div className="grid gap-3">
            <p className="text-sm text-muted-foreground">
              Save these backup codes somewhere safe. Each works once, and they are shown only now.
            </p>
            <div className="grid grid-cols-2 gap-1 rounded-md border p-3 font-mono text-sm">
              {backupCodes.map((backupCode) => (
                <span key={backupCode}>{backupCode}</span>
              ))}
            </div>
            <DialogFooter className="flex-col gap-2 sm:flex-col">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  void navigator.clipboard.writeText(backupCodes.join('\n'));
                  setCopied(true);
                }}
              >
                {copied ? 'Copied' : 'Copy backup codes'}
              </Button>
              <Button type="button" variant="outline" onClick={goBack}>
                {t('multiStepFlow.back')}
              </Button>
              <Button type="button" onClick={() => close(false)}>
                Done
              </Button>
            </DialogFooter>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
