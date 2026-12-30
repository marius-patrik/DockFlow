import { checkCompatibility } from './check-compatibility';
import type { FidelityFeature, SaveAsPlan } from './file-formats';
import { formatById } from './format-by-id';

export function planSaveAs(
  currentName: string,
  formatId: string,
  presentFeatures: readonly FidelityFeature[],
): SaveAsPlan {
  const format = formatById(formatId);
  const report = checkCompatibility(formatId, presentFeatures);
  const base = currentName.replace(/\.[^.]+$/, '') || 'Untitled';
  const extension = format?.extensions[0] ?? formatId;
  return {
    filename: `${base}.${extension}`,
    formatId,
    mime: format?.mime ?? 'application/octet-stream',
    report,
    blockedReason:
      format === undefined
        ? `Unknown format: ${formatId}`
        : format.write === 'none'
          ? `${format.label} cannot be written yet. ${format.note}`
          : null,
  };
}
