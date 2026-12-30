import { Tip } from '@dockflow/lib/components/Tip';
import { Button } from '@dockflow/lib/components/ui/button';
import { countdownSeconds } from '@dockflow/lib/panel-ux/countdown-seconds';
import { cn } from 'cn';
import { type ReactNode, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { CopyButton } from './copy-button';
import { Eye, EyeOff } from './icon';

/** Read-only labelled value with copy + optional reveal toggle. */
export function SecretField({
  label,
  value,
  clipboardClearSeconds,
  secret = false,
  mono = false,
  children,
}: {
  label: string;
  value: string;
  clipboardClearSeconds: number;
  secret?: boolean;
  mono?: boolean;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const [revealed, setRevealed] = useState(false);
  const [revealDeadline, setRevealDeadline] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!revealed || revealDeadline === null) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    const hide = setTimeout(
      () => {
        setRevealed(false);
        setRevealDeadline(null);
      },
      Math.max(0, revealDeadline - Date.now()),
    );
    return () => {
      clearInterval(timer);
      clearTimeout(hide);
    };
  }, [revealed, revealDeadline]);
  if (!value && !children) return null;
  const revealIn = revealed && revealDeadline !== null ? countdownSeconds(revealDeadline, now) : 0;
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <div className="flex items-center gap-1">
        {children ?? (
          <span
            className={cn(
              'min-w-0 flex-1 truncate text-sm break-all whitespace-pre-wrap',
              mono && 'font-mono text-sm',
            )}
          >
            {secret && !revealed ? '••••••••••••' : value}
          </span>
        )}
        {secret ? (
          <Tip
            content={
              revealed
                ? t('keychain.hide', { defaultValue: 'Hide' })
                : t('keychain.reveal', { defaultValue: 'Reveal' })
            }
          >
            <Button
              size="icon-sm"
              variant="ghost"
              className="size-6 shrink-0"
              aria-label={label}
              onClick={() => {
                if (revealed) {
                  setRevealed(false);
                  setRevealDeadline(null);
                } else {
                  setRevealed(true);
                  setRevealDeadline(Date.now() + 15_000);
                }
              }}
            >
              {revealed ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
            </Button>
          </Tip>
        ) : null}
        {revealIn > 0 ? (
          <span role="status" className="shrink-0 text-caption text-muted-foreground">
            {t('panelUx.keychainRevealHidesIn', { seconds: revealIn })}
          </span>
        ) : null}
        <CopyButton
          value={value}
          label={`${t('keychain.copy', { defaultValue: 'Copy' })} ${label}`}
          clipboardClearSeconds={clipboardClearSeconds}
          secret={secret}
        />
      </div>
    </div>
  );
}
