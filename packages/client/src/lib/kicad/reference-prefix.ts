import { REFERENCE_PATTERN } from './schematic-checks';

export function referencePrefix(reference: string): string {
  const match = REFERENCE_PATTERN.exec(reference.trim());
  return match ? (match[1] as string) : reference.replace(/[\d?]+$/, '') || 'U';
}
