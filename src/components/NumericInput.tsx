import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Tip } from '@/components/Tip';
import { Input } from '@/components/ui/input';
import { commitNumericInput } from '@/lib/numeric-input/commit-numeric-input';
import { formatNumericInput } from '@/lib/numeric-input/format-numeric-input';

/**
 * Shared numeric input (UX phases 32 + 34): draft text while editing —
 * nothing commits until blur/Enter, so clearing the field never
 * writes 0. Esc reverts the draft; ArrowUp/Down steps (Shift = ×10);
 * typed units convert (`2s` in a ms field); commit clamps/snaps via
 * the pure engine and reformats in the app locale. Invalid text
 * keeps the previous value and says so. Settings, port fields and
 * the Document insert bars all render this one control.
 */
export function NumericInput({
  id,
  value,
  onChange,
  min,
  max,
  step,
  unit,
  placeholder,
  className,
  disabled,
  'aria-label': ariaLabel,
  'aria-required': ariaRequired,
  'aria-invalid': ariaInvalid,
  'aria-describedby': ariaDescribedBy,
}: {
  id: string;
  value: number;
  onChange: (value: number) => void;
  min?: number | undefined;
  max?: number | undefined;
  step?: number | undefined;
  unit?: string | undefined;
  placeholder?: string | undefined;
  className?: string | undefined;
  disabled?: boolean | undefined;
  'aria-label'?: string | undefined;
  'aria-required'?: boolean | undefined;
  'aria-invalid'?: boolean | undefined;
  'aria-describedby'?: string | undefined;
}) {
  const { t, i18n } = useTranslation();
  const field = { min, max, step, unit };
  const formatted = formatNumericInput(value, { locale: i18n.language, step });
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const skipCommit = useRef(false);

  // External change (reset, profile/engine switch) replaces a stale draft.
  const [seenValue, setSeenValue] = useState(value);
  if (value !== seenValue) {
    setSeenValue(value);
    setDraft(null);
    setInvalid(false);
  }

  const commit = (text: string) => {
    const next = commitNumericInput(text, field);
    setDraft(null);
    if (next === null) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    if (next !== value) onChange(next);
  };

  const range =
    min !== undefined && max !== undefined
      ? `${formatNumericInput(min, { locale: i18n.language, step })}–${formatNumericInput(max, { locale: i18n.language, step })}${unit ? ` ${unit}` : ''}`
      : undefined;

  const input = (
    <div className="relative">
      <Input
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-required={ariaRequired || undefined}
        aria-invalid={invalid || ariaInvalid || undefined}
        aria-describedby={invalid ? `${id}-error` : ariaDescribedBy}
        className={`${unit ? 'pr-10 ' : ''}tabular-nums${className ? ` ${className}` : ''}`}
        value={draft ?? formatted}
        placeholder={placeholder}
        onFocus={(event) => {
          setDraft(formatted);
          event.target.select();
        }}
        onChange={(event) => {
          setDraft(event.target.value);
          setInvalid(false);
        }}
        onBlur={(event) => {
          if (skipCommit.current) {
            skipCommit.current = false;
            setDraft(null);
            return;
          }
          commit(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            commit(event.currentTarget.value);
            skipCommit.current = true;
            event.currentTarget.blur();
          } else if (event.key === 'Escape') {
            skipCommit.current = true;
            setDraft(null);
            setInvalid(false);
            event.currentTarget.blur();
          } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault();
            const amount = (step && step > 0 ? step : 1) * (event.shiftKey ? 10 : 1);
            const base = commitNumericInput(event.currentTarget.value, field) ?? value;
            const next = commitNumericInput(
              String(base + (event.key === 'ArrowUp' ? amount : -amount)),
              field,
            );
            if (next !== null) {
              setInvalid(false);
              setDraft(formatNumericInput(next, { locale: i18n.language, step }));
              if (next !== value) onChange(next);
            }
          }
        }}
      />
      {unit ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-sm text-muted-foreground"
        >
          {unit}
        </span>
      ) : null}
    </div>
  );

  return (
    <div>
      {range ? <Tip content={range}>{input}</Tip> : input}
      {invalid ? (
        <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-destructive">
          {t('settingsNumberInvalid', 'Enter a number — the previous value was kept.')}
        </p>
      ) : null}
    </div>
  );
}
