import { Button } from '@dockflow/lib/components/ui/button';
import {
  type OtpCodeVerdict,
  verifyOtpCode,
} from '@dockflow/plugin-keychain/functions/keychain-otp';
import type { OtpSecretConfig } from '@dockflow/plugin-keychain/functions/keychain-types';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EditField } from './fields';

/**
 * Enrolment proof: type the code the authenticator shows and check it
 * against this config before saving. A mismatch explains what to check
 * instead of silently saving a secret that will never produce a
 * working code; the verdict clears as soon as the code or config
 * changes, so a stale "matches" never rides a different secret.
 */
export function OtpTestCode({ config }: { config: OtpSecretConfig }) {
  const { t } = useTranslation();
  const [entered, setEntered] = useState('');
  const [verdict, setVerdict] = useState<OtpCodeVerdict | null>(null);
  const [checkedFor, setCheckedFor] = useState('');
  const configKey = `${config.kind}:${config.secret}:${config.digits}:${config.period}:${config.counter}:${config.algorithm}`;
  const current = verdict !== null && checkedFor === configKey ? verdict : null;

  const check = () => {
    setVerdict(verifyOtpCode(config, entered));
    setCheckedFor(configKey);
  };

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-end gap-1.5">
        <div className="min-w-0 flex-1">
          <EditField
            id="keychain-otp-test-code"
            label={t('keychain.otp.testCode', {
              defaultValue: 'Test code from your authenticator',
            })}
            value={entered}
            mono
            autoComplete="one-time-code"
            placeholder="123 456"
            invalid={current?.status === 'mismatch'}
            describedBy="keychain-otp-test-code-result"
            onChange={(value) => {
              setEntered(value);
              setVerdict(null);
            }}
          />
        </div>
        <Button size="sm" variant="outline" className="h-8" onClick={check}>
          {t('keychain.otp.testCodeCheck', { defaultValue: 'Check code' })}
        </Button>
      </div>
      <p
        id="keychain-otp-test-code-result"
        role={current ? 'status' : undefined}
        className={
          current?.status === 'match'
            ? 'text-xs text-muted-foreground'
            : current
              ? 'text-xs text-destructive'
              : 'text-xs text-muted-foreground'
        }
      >
        {current?.status === 'match'
          ? t('keychain.otp.testCodeMatch', { defaultValue: 'Code matches — enrolment works.' })
          : current?.status === 'invalid-secret'
            ? t('keychain.otp.invalidSecret', { defaultValue: 'Invalid OTP secret' })
            : current?.status === 'mismatch'
              ? t('keychain.otp.testCodeMismatch', {
                  defaultValue:
                    'That code does not match. Check the secret, digits and period, then try the current code.',
                })
              : t('keychain.otp.testCodeHint', {
                  defaultValue:
                    'Type the code your authenticator shows to prove enrolment works before saving.',
                })}
      </p>
    </div>
  );
}
