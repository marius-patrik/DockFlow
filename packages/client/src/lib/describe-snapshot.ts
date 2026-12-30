/** Human readout for the preview toast / gallery. */
export function describeSnapshot(input: {
  fileName: string;
  width: number | null;
  height: number | null;
  bytes: number | null;
  positionSec: number;
}): string {
  const parts = [input.fileName];
  if (input.width && input.height) parts.push(`${input.width}×${input.height}`);
  if (input.bytes) {
    parts.push(
      input.bytes >= 1024 * 1024
        ? `${(input.bytes / (1024 * 1024)).toFixed(1)} MB`
        : `${Math.max(1, Math.round(input.bytes / 1024))} kB`,
    );
  }
  const total = Math.max(0, Math.floor(input.positionSec));
  const clock = `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
  parts.push(`at ${clock}`);
  return parts.join(' · ');
}
