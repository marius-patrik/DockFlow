import { Tip } from '@dockflow/lib/components/Tip';
import { Button } from '@dockflow/lib/components/ui/button';
import {
  formatOtpCode,
  otpCode,
  otpRemainingMs,
} from '@dockflow/plugin-keychain/functions/keychain-otp';
import type { OtpSecretConfig } from '@dockflow/plugin-keychain/functions/keychain-types';
import { cn } from 'cn';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CopyButton } from './copy-button';
import { RefreshCw } from './icon';

/**
 * Live one-time code with countdown. TOTP re-renders every 250ms and the
 * bar drains over the period; HOTP shows the next counter value and only
 * advances when the user presses "next" (persisted via onAdvance).
 */
export function OtpCodeView({
  config,
  clipboardClearSeconds,
  onAdvance,
}: {
  config: OtpSecretConfig;
  clipboardClearSeconds: number;
  onAdvance?: ((nextCounter: number) => void) | undefined;
}) {
  const { t } = useTranslation();
  const [, setTick] = useState(0);
  useEffect(() => {
    if (config.kind !== 'totp') return;
    const timer = setInterval(() => setTick((tick) => tick + 1), 250);
    return () => clearInterval(timer);
  }, [config.kind]);

  let code = '';
  let error = '';
  try {
    code = config.secret ? otpCode(config) : '';
  } catch {
    error = t('keychain.otp.invalidSecret', { defaultValue: 'Invalid OTP secret' });
  }
  const remaining = otpRemainingMs(config);
  const fraction = config.kind === 'totp' ? remaining / (config.period * 1000) : 0;
  const secondsLeft = Math.ceil(remaining / 1000);

  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-medium text-muted-foreground">
        {t('keychain.otp.code', { defaultValue: 'One-time code' })}
        {config.issuer ? ` · ${config.issuer}` : ''}
      </span>
      {error ? (
        <span className="text-sm text-destructive">{error}</span>
      ) : (
        <div className="flex items-center gap-1">
          <span className="min-w-0 flex-1 font-mono text-lg tracking-widest">
            {code ? formatOtpCode(code) : '—'}
          </span>
          {config.kind === 'totp' ? (
            <span
              className={cn(
                'shrink-0 text-xs tabular-nums',
                secondsLeft <= 5 ? 'text-destructive' : 'text-muted-foreground',
              )}
            >
              {secondsLeft}s
            </span>
          ) : onAdvance ? (
            <Tip content={t('keychain.otp.next', { defaultValue: 'Next code' })}>
              <Button
                size="icon-sm"
                variant="ghost"
                className="size-6 shrink-0"
                onClick={() => onAdvance(config.counter + 1)}
                aria-label={t('keychain.otp.next', { defaultValue: 'Next code' })}
              >
                <RefreshCw className="size-3.5" />
              </Button>
            </Tip>
          ) : null}
          <CopyButton
            value={code}
            label={t('keychain.otp.copyCode', { defaultValue: 'Copy one-time code' })}
            clipboardClearSeconds={clipboardClearSeconds}
          />
        </div>
      )}
      {config.kind === 'totp' && !error ? (
        <div className="h-1 overflow-hidden rounded-full bg-muted">
          <div
            className={cn(
              'h-full rounded-full',
              secondsLeft <= 5 ? 'bg-destructive' : 'bg-primary',
            )}
            style={{ width: `${Math.round(fraction * 100)}%` }}
          />
        </div>
      ) : null}
    </div>
  );
}
