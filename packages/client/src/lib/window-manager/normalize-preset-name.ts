const MAX_NAME_LENGTH = 40;

export function normalizePresetName(name: string): string | null {
  const trimmed = name.trim().slice(0, MAX_NAME_LENGTH);
  return trimmed.length > 0 ? trimmed : null;
}
