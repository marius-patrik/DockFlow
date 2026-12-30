import type { LayoutBlob } from '@/store/app-store';

export function isValidBlob(value: unknown): value is LayoutBlob {
  if (!value || typeof value !== 'object') return false;
  const blob = value as Partial<LayoutBlob>;
  return blob.version === 1 && Boolean(blob.layout) && typeof blob.layout === 'object';
}
