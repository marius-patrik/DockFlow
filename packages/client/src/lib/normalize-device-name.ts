import { text } from './music-devices-text';

export function normalizeDeviceName(value: unknown, fallback: string): string {
  const name = text(value, 60).trim();
  return name || fallback;
}
