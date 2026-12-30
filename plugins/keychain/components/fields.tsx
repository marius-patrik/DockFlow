import { RequiredMark } from '@dockflow/lib/components/FormErrorSummary';
import { Tip } from '@dockflow/lib/components/Tip';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { Label } from '@dockflow/lib/components/ui/label';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { toast } from '@dockflow/lib/components/ui/toast';
import { countdownSeconds } from '@dockflow/lib/panel-ux/countdown-seconds';
import { copySecret, passwordStrength } from '@dockflow/plugin-keychain/functions/keychain-crypto';
import { cn } from 'cn';
import { type ReactNode, useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Copy, Eye, EyeOff } from './icon';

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

/** Editable labelled input (editor form). */
export function EditField({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
  mono = false,
  autoComplete,
  id,
  required = false,
  invalid = false,
  describedBy,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string | undefined;
  placeholder?: string | undefined;
  mono?: boolean | undefined;
  autoComplete?: string | undefined;
  id?: string | undefined;
  required?: boolean | undefined;
  invalid?: boolean | undefined;
  describedBy?: string | undefined;
}) {
  // Every visible label is associated with its control: callers may
  // pin an id (form-error focus), otherwise one is generated here so
  // no call site can render an unassociated label.
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={fieldId} className="text-xs text-muted-foreground">
        {label}
        {required ? <RequiredMark /> : null}
      </Label>
      <Input
        id={fieldId}
        type={type}
        value={value}
        placeholder={placeholder}
        autoComplete={autoComplete}
        aria-required={required || undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className={cn('h-8 text-sm', mono && 'font-mono text-sm')}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

export function EditTextArea({
  label,
  value,
  onChange,
  rows = 4,
  mono = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  mono?: boolean;
}) {
  const fieldId = useId();
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={fieldId} className="text-xs text-muted-foreground">
        {label}
      </Label>
      <Textarea
        id={fieldId}
        value={value}
        rows={rows}
        className={cn('text-sm', mono && 'font-mono text-sm')}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

export const STRENGTH_COLORS = [
  'bg-destructive',
  'bg-[color-mix(in_oklch,var(--destructive),var(--warning))]',
  'bg-warning',
  'bg-[color-mix(in_oklch,var(--warning),var(--success))]',
  'bg-success',
];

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
