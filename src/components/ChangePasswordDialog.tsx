import { useState } from 'react';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/components/ui/toast';
import { changePassword } from '@/lib/auth-client';
import { validateAuthConfirmPassword } from '@/lib/auth-form/validate-auth-confirm-password';
import { validateAuthPassword } from '@/lib/auth-form/validate-auth-password';

/**
 * Change account password (UX §17 security settings): current password
 * proves identity, the consequence is stated before submitting, and
 * signing out other devices is the default so a leaked old password
 * stops working everywhere. This device stays signed in; panel state,
 * passkeys, two-factor and the keychain vault are untouched.
 */
export function ChangePasswordDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [revokeOthers, setRevokeOthers] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempted, setAttempted] = useState(false);

  const currentError = attempted && !current ? t('security.changePassword.currentRequired') : null;
  const nextError = attempted ? validateAuthPassword(next, 'sign-up') : null;
  const confirmCode = attempted ? validateAuthConfirmPassword(next, confirm) : null;
  const confirmError =
    confirmCode === 'required'
      ? t('authForm.repeatPassword')
      : confirmCode === 'mismatch'
        ? t('authForm.passwordsDoNotMatch')
        : null;
  const sameError =
    attempted && current && next && current === next
      ? t('security.changePassword.sameAsCurrent')
      : null;

  const close = (value: boolean) => {
    if (!value) {
      setCurrent('');
      setNext('');
      setConfirm('');
      setError(null);
      setAttempted(false);
      setRevokeOthers(true);
    }
    onOpenChange(value);
  };

  const submit = async () => {
    setAttempted(true);
    if (!current || validateAuthPassword(next, 'sign-up') || confirmCode || current === next) {
      return;
    }
    setBusy(true);
    setError(null);
    const result = await changePassword({
      currentPassword: current,
      newPassword: next,
      revokeOtherSessions: revokeOthers,
    });
    setBusy(false);
    if (result.error) {
      setError(result.error.message ?? t('security.changePassword.failed'));
      return;
    }
    toast.add({
      title: revokeOthers
        ? t('security.changePassword.doneRevoked')
        : t('security.changePassword.done'),
    });
    close(false);
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('security.changePassword.title')}</DialogTitle>
          <DialogDescription>{t('security.changePassword.description')}</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="change-password-current">
              {t('security.changePassword.current')}
            </Label>
            <Input
              id="change-password-current"
              type="password"
              autoComplete="current-password"
              value={current}
              onChange={(event) => setCurrent(event.target.value)}
              aria-invalid={currentError ? true : undefined}
            />
            {currentError ? <p className="text-xs text-destructive">{currentError}</p> : null}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="change-password-next">{t('security.changePassword.next')}</Label>
            <Input
              id="change-password-next"
              type="password"
              autoComplete="new-password"
              value={next}
              onChange={(event) => setNext(event.target.value)}
              aria-invalid={nextError || sameError ? true : undefined}
            />
            {nextError || sameError ? (
              <p className="text-xs text-destructive">{nextError ?? sameError}</p>
            ) : null}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="change-password-confirm">{t('authForm.confirmPassword')}</Label>
            <Input
              id="change-password-confirm"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              aria-invalid={confirmError ? true : undefined}
            />
            {confirmError ? <p className="text-xs text-destructive">{confirmError}</p> : null}
          </div>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={revokeOthers}
              onChange={(event) => setRevokeOthers(event.target.checked)}
            />
            <span>
              {t('security.changePassword.revokeOthers')}
              <span className="block text-xs text-muted-foreground">
                {t('security.changePassword.revokeOthersHint')}
              </span>
            </span>
          </label>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => close(false)}>
              {t('security.changePassword.cancel')}
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? t('security.changePassword.working') : t('security.changePassword.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
