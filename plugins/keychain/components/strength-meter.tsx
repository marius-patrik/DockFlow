import { passwordStrength } from '@dockflow/plugin-keychain/functions/keychain-crypto';
import { cn } from 'cn';
import { useTranslation } from 'react-i18next';
import { STRENGTH_COLORS } from './fields';

/** zxcvbn strength meter (score 0–4) with warning/suggestions. */
export function StrengthMeter({ password }: { password: string }) {
  const { t } = useTranslation();
  if (!password) return null;
  const strength = passwordStrength(password);
  const labels = [
    t('keychain.strength.veryWeak', { defaultValue: 'Very weak' }),
    t('keychain.strength.weak', { defaultValue: 'Weak' }),
    t('keychain.strength.fair', { defaultValue: 'Fair' }),
    t('keychain.strength.strong', { defaultValue: 'Strong' }),
    t('keychain.strength.veryStrong', { defaultValue: 'Very strong' }),
  ];
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <div className="flex flex-1 gap-1">
          {[0, 1, 2, 3, 4].map((segment) => (
            <div
              key={segment}
              className={cn(
                'h-1.5 flex-1 rounded-full',
                segment <= strength.score ? STRENGTH_COLORS[strength.score] : 'bg-muted',
              )}
            />
          ))}
        </div>
        <span className="text-xs text-muted-foreground">{labels[strength.score]}</span>
      </div>
      {strength.warning ? <p className="text-xs text-destructive">{strength.warning}</p> : null}
      {strength.suggestions.length > 0 ? (
        <p className="text-xs text-muted-foreground">{strength.suggestions.join(' ')}</p>
      ) : null}
    </div>
  );
}
