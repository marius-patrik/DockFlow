import { FORMAT_MATRIX, type PlacedFileEntry } from './format-fidelity';

export function placedFileMatrix(): PlacedFileEntry[] {
  return FORMAT_MATRIX.filter((f) => f.read !== 'unsupported').map((f) => ({
    format: f.id,
    link: f.read === 'full' || f.read === 'partial',
    embed: f.read === 'full' || f.read === 'partial',
    editOriginal: f.read === 'full' && f.write === 'full',
    notes: f.read === 'status-only' ? `Status-only: ${f.gate ?? 'no codec wired.'}` : f.notes,
  }));
}
