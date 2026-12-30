import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { useId } from 'react';

/**
 * The one 3D Model sidebar numeric field (UX phase 37): every
 * property component (curve, sculpt, paint, modifiers, …) renders
 * this instead of a private copy, so all 121 fields inherit the
 * shared NumericInput behaviour — draft-until-commit (clearing
 * never writes 0), Esc undo, arrow stepping, decimal commas,
 * locale formatting, invalid text keeps the previous value.
 * Step stays a string at call sites; stock default 0.05.
 */
export function NumberField(props: {
  label: string;
  value: number;
  step?: string;
  min?: number;
  max?: number;
  unit?: string;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className="block text-xs text-muted-foreground">
      {props.label}
      <NumericInput
        id={id}
        aria-label={props.label}
        step={Number(props.step ?? '0.05')}
        min={props.min}
        max={props.max}
        unit={props.unit}
        value={props.value}
        onChange={props.onChange}
      />
    </label>
  );
}
