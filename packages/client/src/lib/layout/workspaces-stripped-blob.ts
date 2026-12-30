import type { LayoutBlob } from '@/store/app-store';
import { currentBlob } from './current-blob';

export function strippedBlob(): LayoutBlob | null {
  const blob = currentBlob();
  if (!blob) return null;
  const { windows: _windows, ...rest } = blob;
  return rest;
}
