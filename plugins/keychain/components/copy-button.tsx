import { Tip } from '@dockflow/lib/components/Tip';
import { Button } from '@dockflow/lib/components/ui/button';
import { toast } from '@dockflow/lib/components/ui/toast';
import { countdownSeconds } from '@dockflow/lib/panel-ux/countdown-seconds';
import { copySecret } from '@dockflow/plugin-keychain/functions/keychain-crypto';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Check, Copy } from './icon';

/** Copy-to-clipboard button; secrets auto-clear after the setting's delay. */
export function CopyButton({
  value,
  label,
  clipboardClearSeconds,
  secret = true,
}: {
  value: string;
  label: string;
  clipboardClearSeconds: number;
  secret?: boolean;
}) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const [clearDeadline, setClearDeadline] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (clearDeadline === null) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [clearDeadline]);
  const clearIn = clearDeadline === null ? 0 : countdownSeconds(clearDeadline, now);
  return (
    <>
      <Tip content={label}>
        <Button
          size="icon-sm"
          variant="ghost"
          className="size-6 shrink-0"
          aria-label={label}
          disabled={!value}
          onClick={() => {
            void copySecret(value, secret ? clipboardClearSeconds : 0)
              .then(() => {
                setCopied(true);
                if (secret && clipboardClearSeconds > 0) {
                  setClearDeadline(Date.now() + clipboardClearSeconds * 1000);
                }
                setTimeout(() => setCopied(false), 1500);
                toast.add({
                  title: t('keychain.copied', { defaultValue: 'Copied to clipboard' }),
                  description:
                    secret && clipboardClearSeconds > 0
                      ? t('keychain.clipboardClears', {
                          defaultValue: 'Clipboard clears in {{seconds}}s',
                          seconds: clipboardClearSeconds,
                        })
                      : undefined,
                });
              })
              .catch(() =>
                toast.add({ title: t('keychain.copyFailed', { defaultValue: 'Copy failed' }) }),
              );
          }}
        >
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
        </Button>
      </Tip>
      {clearIn > 0 ? (
        <span role="status" className="shrink-0 text-caption text-muted-foreground">
          {t('keychain.clipboardClears', {
            defaultValue: 'Clipboard clears in {{seconds}}s',
            seconds: clearIn,
          })}
        </span>
      ) : null}
    </>
  );
}
