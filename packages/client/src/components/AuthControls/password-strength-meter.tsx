import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { estimatePasswordStrength } from '@/lib/auth-form/estimate-password-strength';
import { passwordStrengthLabel } from '@/lib/auth-form/password-strength-label';
import { AUTH_PASSWORD_MIN_LENGTH } from '@/lib/auth-form/validate-auth-password';

/**
 * Four-segment sign-up strength meter; the text label carries the
 * meaning. zxcvbn loads lazily on first password input so the shell
 * bundle stays lean; the lightweight estimator covers the gap.
 */
export function PasswordStrengthMeter({ password }: { password: string }) {
  const { t } = useTranslation();
  const [zxcvbn, setZxcvbn] = useState<{
    score: number;
    warning: string;
    suggestions: string[];
  } | null>(null);
  useEffect(() => {
    if (!password) {
      setZxcvbn(null);
      return;
    }
    let cancelled = false;
    void import('@dockflow/plugin-keychain/functions/keychain-crypto/password-strength')
      .then((module) => {
        if (!cancelled) setZxcvbn(module.passwordStrength(password));
      })
      .catch(() => {
        // Estimator below already covers the meter; a failed lazy
        // chunk must not surface as an unhandled rejection.
        if (!cancelled) setZxcvbn(null);
      });
    return () => {
      cancelled = true;
    };
  }, [password]);
  const strength = zxcvbn
    ? passwordStrengthLabel(zxcvbn.score)
    : estimatePasswordStrength(password);
  const hint = zxcvbn?.warning || zxcvbn?.suggestions[0];
  const label = t(
    (
      [
        'authForm.strengthWeak',
        'authForm.strengthFair',
        'authForm.strengthGood',
        'authForm.strengthStrong',
      ] as const
    )[strength.score],
  );
  return (
    <div id="auth-password-hint" className="grid gap-1">
      <div className="flex items-center gap-2">
        <meter
          className="sr-only"
          aria-label={t('authForm.passwordStrength', { label })}
          min={0}
          max={3}
          value={password ? strength.score : 0}
        />
        <div className="flex flex-1 gap-1" aria-hidden="true">
          {[0, 1, 2, 3].map((segment) => (
            <span
              key={segment}
              className={`h-1 flex-1 rounded-full ${
                password && segment <= strength.score
                  ? strength.score === 0
                    ? 'bg-destructive'
                    : 'bg-primary'
                  : 'bg-muted'
              }`}
            />
          ))}
        </div>
        <span aria-live="polite" className="text-xs text-muted-foreground">
          {password ? label : t('authForm.atLeastCharacters', { count: AUTH_PASSWORD_MIN_LENGTH })}
        </span>
      </div>
      {password && hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
