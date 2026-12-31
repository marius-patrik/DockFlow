import { normalizeBinding } from './normalize-binding';

/** macOS equivalent: Ctrl→Cmd, Alt→Option, F-keys unchanged. */
export function macBinding(binding: string): string {
  const normalized = normalizeBinding(binding);
  if (!normalized) return binding;
  return normalized
    .split('+')
    .map((part) => (part === 'Ctrl' ? 'Cmd' : part === 'Alt' ? 'Option' : part))
    .join('+');
}
