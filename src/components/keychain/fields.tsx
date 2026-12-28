import { cn } from 'cn';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RequiredMark } from '@/components/FormErrorSummary';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { copySecret, passwordStrength } from '@/lib/keychain-crypto';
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
  return (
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
              setTimeout(() => setCopied(false), 1500);
              toast.add({
                title: t('keychain.copied', { defaultValue: 'Copied' }),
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
  if (!value && !children) return null;
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <div className="flex items-center gap-1">
        {children ?? (
          <span
            className={cn(
              'min-w-0 flex-1 truncate text-sm break-all whitespace-pre-wrap',
              mono && 'font-mono text-[13px]',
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
              onClick={() => setRevealed((current) => !current)}
            >
              {revealed ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
            </Button>
          </Tip>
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
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
        {required ? <RequiredMark /> : null}
      </Label>
      <Input
        id={id}
        type={type}
        value={value}
        placeholder={placeholder}
        autoComplete={autoComplete}
        aria-required={required || undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className={cn('h-8 text-sm', mono && 'font-mono text-[13px]')}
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
  return (
    <div className="flex flex-col gap-1">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <Textarea
        value={value}
        rows={rows}
        className={cn('text-sm', mono && 'font-mono text-[13px]')}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

const STRENGTH_COLORS = [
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
