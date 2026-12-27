import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Tip } from '@/components/Tip';
import { Input } from '@/components/ui/input';
import { commitNumericInput } from '@/lib/numeric-input/commit-numeric-input';
import { formatNumericInput } from '@/lib/numeric-input/format-numeric-input';
import type { SettingField } from '@/lib/settings';

/**
 * Numeric setting input (UX phase 32): draft text while editing —
 * nothing persists until commit (blur/Enter), so clearing the field
 * never writes 0. Esc reverts the draft; ArrowUp/Down steps
 * (Shift = ×10); typed units convert (`2s` in a ms field); commit
 * clamps/snaps via the pure engine and reformats in the app locale.
 */
export function NumberSettingControl({
  field,
  id,
  value,
  onChange,
}: {
  field: SettingField;
  id: string;
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  const { t, i18n } = useTranslation();
  const numeric = typeof value === 'number' ? value : Number(field.default ?? 0);
  const formatted = formatNumericInput(numeric, { locale: i18n.language, step: field.step });
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const skipCommit = useRef(false);

  // External change (reset, profile switch) replaces a stale draft.
  const [seenNumeric, setSeenNumeric] = useState(numeric);
  if (numeric !== seenNumeric) {
    setSeenNumeric(numeric);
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
    if (next !== numeric) onChange(next);
  };

  const range =
    field.min !== undefined && field.max !== undefined
      ? `${formatNumericInput(field.min, { locale: i18n.language, step: field.step })}–${formatNumericInput(field.max, { locale: i18n.language, step: field.step })}${field.unit ? ` ${field.unit}` : ''}`
      : undefined;

  const input = (
    <div className="relative">
      <Input
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? `${id}-error` : undefined}
        className={field.unit ? 'pr-10 tabular-nums' : 'tabular-nums'}
        value={draft ?? formatted}
        placeholder={field.placeholder}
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
            const step =
              (field.step && field.step > 0 ? field.step : 1) * (event.shiftKey ? 10 : 1);
            const base = commitNumericInput(event.currentTarget.value, field) ?? numeric;
            const next = commitNumericInput(
              String(base + (event.key === 'ArrowUp' ? step : -step)),
              field,
            );
            if (next !== null) {
              setInvalid(false);
              setDraft(formatNumericInput(next, { locale: i18n.language, step: field.step }));
              if (next !== numeric) onChange(next);
            }
          }
        }}
      />
      {field.unit ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-sm text-muted-foreground"
        >
          {field.unit}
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
