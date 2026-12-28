import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Tip } from '@/components/Tip';
import { Input } from '@/components/ui/input';
import { commitNumericInput } from '@/lib/numeric-input/commit-numeric-input';
import { explainNumericCommit } from '@/lib/numeric-input/explain-numeric-commit';
import { formatNumericInput } from '@/lib/numeric-input/format-numeric-input';

/**
 * Shared numeric input (UX phases 32 + 34): draft text while editing —
 * nothing commits until blur/Enter, so clearing the field never
 * writes 0. Esc reverts the draft; ArrowUp/Down steps (Shift = ×10);
 * typed units convert (`2s` in a ms field); commit clamps/snaps via
 * the pure engine and reformats in the app locale. Invalid text
 * keeps the previous value and says so. Settings, port fields and
 * the Document insert bars all render this one control.
 *
 * `OptionalNumericInput` (phase 39) is the same control for fields
 * whose value is legitimately unset (`number | null`, e.g. picture
 * size = natural, axis bound = Auto): committing empty text commits
 * `null` and the placeholder shows while unset.
 */
type NumericInputChromeProps = {
  id?: string | undefined;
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
};

export function NumericInput(
  props: NumericInputChromeProps & {
    value: number;
    onChange: (value: number) => void;
  },
) {
  const { value, onChange, ...chrome } = props;
  return (
    <NumericInputField
      {...chrome}
      value={value}
      allowEmpty={false}
      onChange={(next) => {
        if (next !== null) onChange(next);
      }}
    />
  );
}

export function OptionalNumericInput(
  props: NumericInputChromeProps & {
    value: number | null;
    onChange: (value: number | null) => void;
  },
) {
  const { value, onChange, ...chrome } = props;
  return <NumericInputField {...chrome} value={value} allowEmpty onChange={onChange} />;
}

function NumericInputField({
  id: idProp,
  value,
  onChange,
  allowEmpty,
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
}: NumericInputChromeProps & {
  value: number | null;
  onChange: (value: number | null) => void;
  allowEmpty: boolean;
}) {
  const { t, i18n } = useTranslation();
  const generatedId = useId();
  const id = idProp ?? generatedId;
  const field = { min, max, step, unit };
  const formatted =
    value === null ? '' : formatNumericInput(value, { locale: i18n.language, step });
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const [adjustedTo, setAdjustedTo] = useState<number | null>(null);
  const skipCommit = useRef(false);

  // External change (reset, profile/engine switch) replaces a stale draft.
  const [seenValue, setSeenValue] = useState(value);
  if (value !== seenValue) {
    setSeenValue(value);
    setDraft(null);
    setInvalid(false);
    // adjustedTo survives: the commit itself changes `value`, and the
    // explanation must stay until the next edit (cleared on focus).
  }

  const commit = (text: string) => {
    setDraft(null);
    if (allowEmpty && text.trim() === '') {
      setInvalid(false);
      if (value !== null) onChange(null);
      return;
    }
    const explained = explainNumericCommit(text, field);
    if (explained === null) {
      setInvalid(true);
      setAdjustedTo(null);
      return;
    }
    setInvalid(false);
    // Never a silent clamp (§15): a snapped/clamped commit says so
    // inline, with the value that actually landed.
    setAdjustedTo(explained.adjustment ? explained.value : null);
    if (explained.value !== value) onChange(explained.value);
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
          setAdjustedTo(null);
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
            const base = commitNumericInput(event.currentTarget.value, field) ?? value ?? min ?? 0;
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
      ) : adjustedTo !== null ? (
        <p id={`${id}-adjusted`} role="status" className="mt-1 text-sm text-muted-foreground">
          {t('settingsNumberAdjusted', {
            value: formatNumericInput(adjustedTo, { locale: i18n.language, step }),
            range: range ?? '',
            defaultValue: 'Adjusted to {{value}} — allowed range {{range}}.',
          })}
        </p>
      ) : null}
    </div>
  );
}
