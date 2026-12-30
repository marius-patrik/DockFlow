import { PLACEHOLDER } from './secret-scan';

export function isPlaceholderValue(value: string): boolean {
  return (
    value.length < 16 ||
    PLACEHOLDER.test(value) ||
    /^(.)\1+$/.test(value) ||
    !(/[a-zA-Z]/.test(value) && /[0-9]/.test(value))
  );
}
