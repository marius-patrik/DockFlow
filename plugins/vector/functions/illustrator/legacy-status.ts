import { formatEntry } from './format-entry';
import type { FormatEntry } from './format-fidelity';

export function legacyStatus(id: string): FormatEntry | null {
  const entry = formatEntry(id);
  return entry && (entry.read === 'status-only' || entry.write === 'status-only') ? entry : null;
}
