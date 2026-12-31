import { formatForExtension } from './format-for-extension';
import { sniffFormat } from './sniff-format';

/** Extension vs bytes disagreement (renamed file), for the open dialog. */
export function formatMismatch(
  filename: string,
  bytes: Uint8Array,
): { byExtension: string | null; byContent: string | null } | null {
  const byExtension = formatForExtension(filename)?.id ?? null;
  const byContent = sniffFormat(bytes);
  if (!byContent || byContent === byExtension) return null;
  return { byExtension, byContent };
}
