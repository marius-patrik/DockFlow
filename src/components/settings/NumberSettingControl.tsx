import { NumericInput } from '@/components/NumericInput';
import type { SettingField } from '@/lib/settings';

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
}: {
  field: SettingField;
  id: string;
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  const numeric = typeof value === 'number' ? value : Number(field.default ?? 0);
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
    />
  );
}
