import { FORMAT_MATRIX, type FormatEntry } from './format-fidelity';

export function formatEntry(idOrExtension: string): FormatEntry | null {
  const key = idOrExtension.toLowerCase().replace(/^\./, '');
  return FORMAT_MATRIX.find((f) => f.id === key || f.extensions.includes(key)) ?? null;
}
