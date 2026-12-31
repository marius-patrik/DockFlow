import { NumericInput } from '@dockflow/lib/components/NumericInput';
import type { SettingField } from '@dockflow/lib/settings';

/**
 * Numeric setting input (UX phase 32): thin adapter from a settings
 * schema field to the shared NumericInput (phase 34) — draft-until-
 * commit, Esc undo, arrow stepping, typed-unit conversion and
 * clamp/snap all live in the one component.
 */
export function NumberSettingControl({
  field,
  id,
  value,
  onChange,
  ariaLabel,
  describedBy,
  invalid,
}: {
  field: SettingField;
  id: string;
  value: unknown;
  onChange: (value: unknown) => void;
  ariaLabel?: string | undefined;
  describedBy?: string | undefined;
  invalid?: boolean | undefined;
}) {
  // A stored string number ("12") or a junk default must never reach
  // NumericInput as NaN, which would render an uneditable "NaN" draft.
  const parsed = typeof value === 'number' || typeof value === 'string' ? Number(value) : NaN;
  const fallback = Number(field.default ?? field.min ?? 0);
  const numeric = Number.isFinite(parsed)
    ? parsed
    : Number.isFinite(fallback)
      ? fallback
      : (field.min ?? 0);
  return (
    <NumericInput
      id={id}
      value={numeric}
      onChange={onChange}
      min={field.min}
      max={field.max}
      step={field.step}
      unit={field.unit}
      placeholder={field.placeholder}
      aria-label={ariaLabel}
      aria-required={field.required || undefined}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
    />
  );
}
