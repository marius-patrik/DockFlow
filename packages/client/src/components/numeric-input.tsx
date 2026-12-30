import type { NumericInputChromeProps } from './NumericInput';
import { NumericInputField } from './NumericInput-numeric-input-field';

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
