import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { PALETTE_USAGE_STORAGE_KEY, type PaletteUsage } from './palette-usage';

export function loadPaletteUsage(): PaletteUsage {
  try {
    const raw = readScopedMirror(PALETTE_USAGE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as PaletteUsage;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    // Storage unavailable or corrupt (private mode): frecency is best-effort.
    return {};
  }
}
