import type { NumericInputChromeProps } from './NumericInput';
import { NumericInputField } from './NumericInput-numeric-input-field';

export function OptionalNumericInput(
  props: NumericInputChromeProps & {
    value: number | null;
    onChange: (value: number | null) => void;
  },
) {
  const { value, onChange, ...chrome } = props;
  return <NumericInputField {...chrome} value={value} allowEmpty onChange={onChange} />;
}
