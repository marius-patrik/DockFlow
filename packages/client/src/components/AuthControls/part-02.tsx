import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
/** Part 2 of 2 — split from ../AuthControls.tsx; entry re-exports all parts. */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff } from '@/components/AnimatedIcon';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { RequiredMark } from '@/components/required-mark';
import { Tip } from '@/components/Tip';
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
import { signIn, signUp, twoFactor } from '@/lib/auth-client';
import { authErrorMessage } from '@/lib/auth-form/auth-error-message';
import { passkeyCeremonyOutcome } from '@/lib/auth-form/passkey-ceremony-outcome';
import { resolveAuthEntryOrder } from '@/lib/auth-form/resolve-auth-entry-order';
import { validateAuthConfirmPassword } from '@/lib/auth-form/validate-auth-confirm-password';
import { validateAuthEmail } from '@/lib/auth-form/validate-auth-email';
import { validateAuthPassword } from '@/lib/auth-form/validate-auth-password';
import { collectFormErrors } from '@/lib/form-errors/collect-form-errors';
import { firstFormErrorFieldId } from '@/lib/form-errors/first-form-error-field-id';
import { clearPendingInviteToken } from '@/lib/invite-link/clear-pending-invite-token';
import { pendingInviteToken } from '@/lib/invite-link/pending-invite-token';
import { useTRPC } from '@/lib/trpc';
import { useSetting } from '@/lib/use-setting';
import { useAppStore } from '@/store/app-store';
import { PasswordStrengthMeter } from './password-strength-meter';
import { ProviderIcon } from './provider-icon';
import { useAvailableProviders } from './use-available-providers';
import { usePasskeyEnabled } from './use-passkey-enabled';

/** Global sign-in dialog, mounted once in App and opened via the store. */
export function AuthDialog() {
  const { t } = useTranslation();
  const open = useAppStore((state) => state.authDialogOpen);
  const setOpen = useAppStore((state) => state.setAuthDialogOpen);
  const availableProviders = useAvailableProviders();
  const passkeyUi = usePasskeyEnabled();
  const preferPasskey = useSetting<boolean>('auth.preferPasskey') !== false;
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [touched, setTouched] = useState({ email: false, password: false, confirm: false });
  // Two-factor step after a correct password (.agents/notes/requirements/login-2fa.md).
  const [twoFactorStep, setTwoFactorStep] = useState<null | 'totp' | 'backup'>(null);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  // Pending workspace invite (PLAN row 61): preview banner, bound
  // email prefill, and a sign-up admission claim before registering.
  const trpc = useTRPC();
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  useEffect(() => {
    if (open) setInviteToken(pendingInviteToken());
  }, [open]);
  const invitePreview = useQuery({
    ...trpc.workspaces.invitePreview.queryOptions({ token: inviteToken ?? '' }),
    enabled: Boolean(open && inviteToken),
  });
  const claimInvite = useMutation(trpc.workspaces.claimInviteForSignup.mutationOptions());
  useEffect(() => {
    const data = invitePreview.data;
    if (data?.usable) {
      setMode('sign-up');
      if (data.email) setEmail((current) => current || (data.email as string));
    }
  }, [invitePreview.data]);

  const emailError = touched.email ? validateAuthEmail(email) : null;
  const passwordError = touched.password ? validateAuthPassword(password, mode) : null;
  const confirmErrorCode =
    mode === 'sign-up' && touched.confirm
      ? validateAuthConfirmPassword(password, confirmPassword)
      : null;
  const confirmMessage = (code: ReturnType<typeof validateAuthConfirmPassword>) =>
    code === 'required'
      ? t('authForm.repeatPassword')
      : code === 'mismatch'
        ? t('authForm.passwordsDoNotMatch')
        : null;
  const confirmError = confirmMessage(confirmErrorCode);
  // Summary mirrors the inline errors once a submit has failed
  // (UX phase 30); it clears itself as fields are fixed.
  const twoFactorLabel = twoFactorStep === 'backup' ? 'Backup code' : 'Authenticator code';
  const twoFactorError = twoFactorStep
    ? twoFactorStep === 'totp'
      ? twoFactorCode.length === 6
        ? null
        : 'Enter the 6-digit code from your authenticator app.'
      : twoFactorCode.trim()
        ? null
        : 'Enter one of your backup codes.'
    : null;
  const formErrors = submitAttempted
    ? collectFormErrors(
        twoFactorStep
          ? [
              {
                fieldId: 'auth-two-factor-code',
                label: twoFactorLabel,
                message: twoFactorError,
              },
            ]
          : [
              { fieldId: 'auth-email', label: 'Email', message: emailError },
              { fieldId: 'auth-password', label: 'Password', message: passwordError },
              {
                fieldId: 'auth-confirm-password',
                label: t('authForm.confirmPassword'),
                message: confirmError,
              },
            ],
      )
    : [];

  const close = (next: boolean) => {
    if (!next) {
      setPassword('');
      setConfirmPassword('');
      setTwoFactorStep(null);
      setTwoFactorCode('');
      setError(null);
      setSubmitAttempted(false);
      setTouched({ email: false, password: false, confirm: false });
      setShowPassword(false);
      setCapsLock(false);
    }
    setOpen(next);
  };

  const signInWithPasskey = async (autoFill = false) => {
    if (!autoFill) {
      setBusy(true);
      setError(null);
    }
    const result = await signIn.passkey(autoFill ? { autoFill: true } : undefined);
    if (!autoFill) setBusy(false);
    if (result.error) {
      // Cancelled ceremony / no credential for autofill: silent.
      if (!autoFill) {
        const outcome = passkeyCeremonyOutcome(result.error, 'sign-in');
        if (outcome.kind === 'failed')
          setError(t(`accountSecurity.passkeyError.${outcome.messageKey}`));
      }
      return;
    }
    close(false);
    await queryClient.invalidateQueries();
  };

  const signInWithPasskeyRef = useRef(signInWithPasskey);
  signInWithPasskeyRef.current = signInWithPasskey;
  // Conditional UI: offer passkeys from the email field on open.
  useEffect(() => {
    if (open && mode === 'sign-in' && passkeyUi.enabled && passkeyUi.conditionalUi) {
      fireAndForget('offer conditional passkey sign-in', signInWithPasskeyRef.current(true));
    }
  }, [open, mode, passkeyUi.enabled, passkeyUi.conditionalUi]);

  const submit = async () => {
    if (twoFactorStep) {
      const errors = collectFormErrors([
        { fieldId: 'auth-two-factor-code', label: twoFactorLabel, message: twoFactorError },
      ]);
      if (errors.length > 0) {
        setSubmitAttempted(true);
        const firstFieldId = firstFormErrorFieldId(errors);
        if (firstFieldId) focusFormField(firstFieldId);
        return;
      }
      setSubmitAttempted(false);
      setBusy(true);
      setError(null);
      const result =
        twoFactorStep === 'totp'
          ? await twoFactor.verifyTotp({ code: twoFactorCode.trim() })
          : await twoFactor.verifyBackupCode({ code: twoFactorCode.trim() });
      setBusy(false);
      if (result.error) {
        setError(
          twoFactorStep === 'totp'
            ? 'That code was not accepted. Check your authenticator app and try again.'
            : 'That backup code was not accepted. Check it and try again.',
        );
        return;
      }
      close(false);
      await queryClient.invalidateQueries();
      return;
    }
    setTouched({ email: true, password: true, confirm: true });
    const errors = collectFormErrors([
      { fieldId: 'auth-email', label: 'Email', message: validateAuthEmail(email) },
      {
        fieldId: 'auth-password',
        label: 'Password',
        message: validateAuthPassword(password, mode),
      },
      ...(mode === 'sign-up'
        ? [
            {
              fieldId: 'auth-confirm-password',
              label: t('authForm.confirmPassword'),
              message: confirmMessage(validateAuthConfirmPassword(password, confirmPassword)),
            },
          ]
        : []),
    ]);
    if (errors.length > 0) {
      // Explain, don't just refuse: summary + focus first error.
      setSubmitAttempted(true);
      const firstFieldId = firstFormErrorFieldId(errors);
      if (firstFieldId) focusFormField(firstFieldId);
      return;
    }
    setSubmitAttempted(false);
    setBusy(true);
    setError(null);
    if (mode === 'sign-up' && inviteToken) {
      try {
        await claimInvite.mutateAsync({ token: inviteToken, email: email.trim() });
      } catch (claimError) {
        setBusy(false);
        setError(claimError instanceof Error ? claimError.message : 'Invite claim failed');
        return;
      }
    }
    const result =
      mode === 'sign-up'
        ? await signUp.email({
            name: name || email.trim().split('@')[0] || email.trim(),
            email: email.trim(),
            password,
          })
        : await signIn.email({ email: email.trim(), password });
    setBusy(false);
    if (result.error) {
      setError(authErrorMessage(result.error, mode));
      return;
    }
    if (
      mode === 'sign-in' &&
      (result.data as { twoFactorRedirect?: boolean } | null)?.twoFactorRedirect
    ) {
      setPassword('');
      setTwoFactorCode('');
      setSubmitAttempted(false);
      setTwoFactorStep('totp');
      return;
    }
    if (mode === 'sign-up' && inviteToken) {
      // The server accepted the invite into the workspace on creation.
      clearPendingInviteToken();
      setInviteToken(null);
    }
    close(false);
    await queryClient.invalidateQueries();
  };

  const entryOrder = resolveAuthEntryOrder({
    passkeyEnabled: passkeyUi.enabled,
    preferPasskey,
    mode,
  });

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {twoFactorStep
              ? 'Two-factor authentication'
              : mode === 'sign-up'
                ? 'Create account'
                : 'Welcome back'}
          </DialogTitle>
          <DialogDescription>
            {twoFactorStep === 'totp'
              ? 'Enter the 6-digit code from your authenticator app.'
              : twoFactorStep === 'backup'
                ? 'Enter one of your backup codes. Each code works once.'
                : mode === 'sign-up'
                  ? 'Create a Dockflow account with email and password.'
                  : 'Sign in to your Dockflow account.'}
          </DialogDescription>
        </DialogHeader>
        {!twoFactorStep && inviteToken && invitePreview.data ? (
          <div className="grid gap-1 rounded-lg border border-border px-3 py-2 text-sm">
            <p className="font-medium">{t('invite.bannerTitle')}</p>
            <p className="text-muted-foreground">
              {invitePreview.data.usable
                ? invitePreview.data.workspaceName
                  ? t('invite.bannerBody', {
                      inviter: invitePreview.data.inviterName ?? t('invite.inviterFallback'),
                      workspace: invitePreview.data.workspaceName,
                      role: t(`workspaces.roles.${invitePreview.data.role ?? 'member'}`),
                    })
                  : t('invite.bannerGeneric', {
                      role: t(`workspaces.roles.${invitePreview.data.role ?? 'member'}`),
                    })
                : t('invite.invalid', { reason: invitePreview.data.rejection ?? 'not-found' })}
            </p>
            {invitePreview.data.usable ? (
              <p className="text-muted-foreground">{t('invite.signUpNote')}</p>
            ) : null}
            <div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  clearPendingInviteToken();
                  setInviteToken(null);
                }}
              >
                {t('invite.dismiss')}
              </Button>
            </div>
          </div>
        ) : null}
        {!twoFactorStep && entryOrder === 'passkey-first' ? (
          <div className="grid gap-2">
            <Button type="button" disabled={busy} onClick={() => void signInWithPasskey()}>
              {t('accountSecurity.passkeyFirst')}
            </Button>
            <p className="text-center text-xs text-muted-foreground">
              {t('accountSecurity.passkeyFallback')}
            </p>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span
                className="h-(--menu-separator-height) flex-1 self-center bg-(--menu-separator-color)"
                aria-hidden
              />
              {t('accountSecurity.orWithEmail')}
              <span
                className="h-(--menu-separator-height) flex-1 self-center bg-(--menu-separator-color)"
                aria-hidden
              />
            </div>
          </div>
        ) : null}
        {!twoFactorStep && mode === 'sign-in' && passkeyUi.diagnostic ? (
          <p className="rounded-lg border border-border px-3 py-2 text-xs text-muted-foreground">
            {passkeyUi.diagnostic.kind === 'origin-mismatch'
              ? t('accountSecurity.passkeyElsewhere', {
                  origins: passkeyUi.diagnostic.origins.join(', '),
                })
              : t('accountSecurity.passkeyUnsupported')}
          </p>
        ) : null}
        {!twoFactorStep && availableProviders.length > 0 ? (
          <div className="grid gap-2">
            {availableProviders.map((provider) => (
              <Button
                key={provider.id}
                variant="outline"
                onClick={() => void signIn.social({ provider: provider.id, callbackURL: '/' })}
              >
                <ProviderIcon path={provider.icon.path} />
                Continue with {provider.label}
              </Button>
            ))}
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span
                className="h-(--menu-separator-height) flex-1 self-center bg-(--menu-separator-color)"
                aria-hidden
              />
              or with email
              <span
                className="h-(--menu-separator-height) flex-1 self-center bg-(--menu-separator-color)"
                aria-hidden
              />
            </div>
          </div>
        ) : null}
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            fireAndForget('submit auth form', submit());
          }}
        >
          {twoFactorStep ? (
            <div className="grid gap-1.5">
              <FormErrorSummary errors={formErrors} />
              <Label htmlFor="auth-two-factor-code">
                {twoFactorLabel}
                <RequiredMark />
              </Label>
              <Input
                id="auth-two-factor-code"
                aria-required
                aria-invalid={submitAttempted && twoFactorError ? true : undefined}
                aria-describedby={
                  submitAttempted && twoFactorError ? 'auth-two-factor-code-error' : undefined
                }
                inputMode={twoFactorStep === 'totp' ? 'numeric' : 'text'}
                autoComplete="one-time-code"
                autoFocus
                value={twoFactorCode}
                onChange={(event) =>
                  setTwoFactorCode(
                    twoFactorStep === 'totp'
                      ? event.target.value.replace(/\D/g, '').slice(0, 6)
                      : event.target.value,
                  )
                }
                placeholder={twoFactorStep === 'totp' ? '123456' : 'xxxx-xxxx'}
              />
              {submitAttempted && twoFactorError ? (
                <p id="auth-two-factor-code-error" className="text-xs text-destructive">
                  {twoFactorError}
                </p>
              ) : null}
            </div>
          ) : null}
          {!twoFactorStep && mode === 'sign-up' ? (
            <div className="grid gap-1.5">
              <Label htmlFor="auth-name">Name</Label>
              <Input
                id="auth-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                autoComplete="name"
              />
            </div>
          ) : null}
          {!twoFactorStep ? <FormErrorSummary errors={formErrors} /> : null}
          {!twoFactorStep ? (
            <div className="grid gap-1.5">
              <Label htmlFor="auth-email">
                Email
                <RequiredMark />
              </Label>
              <Input
                id="auth-email"
                type="email"
                inputMode="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                onBlur={() => setTouched((prev) => ({ ...prev, email: true }))}
                autoComplete={passkeyUi.enabled ? 'email webauthn' : 'email'}
                aria-required="true"
                aria-invalid={emailError ? true : undefined}
                aria-describedby={emailError ? 'auth-email-error' : undefined}
              />
              {emailError ? (
                <p id="auth-email-error" className="text-xs text-destructive">
                  {emailError}
                </p>
              ) : null}
            </div>
          ) : null}
          {!twoFactorStep ? (
            <div className="grid gap-1.5">
              <Label htmlFor="auth-password">
                Password
                <RequiredMark />
              </Label>
              <div className="relative">
                <Input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  onBlur={() => {
                    setTouched((prev) => ({ ...prev, password: true }));
                    setCapsLock(false);
                  }}
                  onKeyDown={(event) => setCapsLock(event.getModifierState('CapsLock'))}
                  onKeyUp={(event) => setCapsLock(event.getModifierState('CapsLock'))}
                  autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'}
                  aria-required="true"
                  aria-invalid={passwordError ? true : undefined}
                  aria-describedby={
                    passwordError
                      ? 'auth-password-error'
                      : mode === 'sign-up'
                        ? 'auth-password-hint'
                        : undefined
                  }
                  className="pe-9"
                />
                <Tip
                  content={showPassword ? t('authForm.hidePassword') : t('authForm.showPassword')}
                >
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute top-1/2 end-1 size-7 -translate-y-1/2"
                    aria-label={
                      showPassword ? t('authForm.hidePassword') : t('authForm.showPassword')
                    }
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((prev) => !prev)}
                  >
                    {showPassword ? (
                      <EyeOff className="size-(--icon-size)" />
                    ) : (
                      <Eye className="size-(--icon-size)" />
                    )}
                  </Button>
                </Tip>
              </div>
              {capsLock ? (
                <p aria-live="polite" className="text-xs text-muted-foreground">
                  {t('authForm.capsLockOn')}
                </p>
              ) : null}
              {passwordError ? (
                <p id="auth-password-error" className="text-xs text-destructive">
                  {passwordError}
                </p>
              ) : mode === 'sign-up' ? (
                <PasswordStrengthMeter password={password} />
              ) : null}
            </div>
          ) : null}
          {!twoFactorStep && mode === 'sign-up' ? (
            <div className="grid gap-1.5">
              <Label htmlFor="auth-confirm-password">
                {t('authForm.confirmPassword')}
                <RequiredMark />
              </Label>
              <Input
                id="auth-confirm-password"
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                onBlur={() => setTouched((prev) => ({ ...prev, confirm: true }))}
                autoComplete="new-password"
                aria-required="true"
                aria-invalid={confirmError ? true : undefined}
                aria-describedby={
                  confirmError
                    ? 'auth-confirm-password-error'
                    : confirmPassword && confirmPassword === password
                      ? 'auth-confirm-password-match'
                      : undefined
                }
              />
              {confirmError ? (
                <p id="auth-confirm-password-error" className="text-xs text-destructive">
                  {confirmError}
                </p>
              ) : confirmPassword && confirmPassword === password ? (
                <p
                  id="auth-confirm-password-match"
                  aria-live="polite"
                  className="text-xs text-muted-foreground"
                >
                  {t('authForm.passwordsMatch')}
                </p>
              ) : null}
            </div>
          ) : null}
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <DialogFooter className="flex-col gap-2 sm:flex-col">
            <Button type="submit" disabled={busy}>
              {busy
                ? 'Working…'
                : twoFactorStep
                  ? 'Verify'
                  : mode === 'sign-up'
                    ? 'Create account'
                    : 'Sign in'}
            </Button>
            {passkeyUi.enabled &&
            mode === 'sign-in' &&
            (twoFactorStep || entryOrder === 'email-first') ? (
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => void signInWithPasskey()}
              >
                {t('accountSecurity.passkeyInstead')}
              </Button>
            ) : null}
            {twoFactorStep ? (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setTwoFactorStep(twoFactorStep === 'totp' ? 'backup' : 'totp');
                  setTwoFactorCode('');
                  setSubmitAttempted(false);
                  setError(null);
                }}
              >
                {twoFactorStep === 'totp'
                  ? 'Use a backup code instead'
                  : 'Use authenticator app instead'}
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setMode(mode === 'sign-up' ? 'sign-in' : 'sign-up');
                  setConfirmPassword('');
                  setError(null);
                  setSubmitAttempted(false);
                  setTouched({ email: false, password: false, confirm: false });
                  setCapsLock(false);
                }}
              >
                {mode === 'sign-up'
                  ? 'Already have an account? Sign in'
                  : 'New here? Create account'}
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
