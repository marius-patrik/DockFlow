import { normalizeHex } from './normalize-hex';

export function hexToRgb(hex: string): [number, number, number] {
  const normalized = normalizeHex(hex) || '#000000';
  return [
    Number.parseInt(normalized.slice(1, 3), 16) / 255,
    Number.parseInt(normalized.slice(3, 5), 16) / 255,
    Number.parseInt(normalized.slice(5, 7), 16) / 255,
  ];
}
