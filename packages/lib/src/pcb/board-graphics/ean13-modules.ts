import {
  EAN_G,
  EAN_L,
  EAN_PARITY,
  EAN_R,
} from '@dockflow/lib/pcb/board-graphics/board-graphics-types';

export function ean13Modules(content: string): string[] {
  const digits = content.replace(/\D/g, '').padStart(12, '0').slice(0, 12);
  const check =
    (10 -
      (digits.split('').reduce((sum, digit, i) => sum + Number(digit) * (i % 2 === 0 ? 1 : 3), 0) %
        10)) %
    10;
  const full = digits + String(check);
  const parity = EAN_PARITY[Number(full[0])] as string;
  let row = '101';
  for (let i = 1; i <= 6; i += 1)
    row += (parity[i - 1] === 'L' ? EAN_L : EAN_G)[Number(full[i])] as string;
  row += '01010';
  for (let i = 7; i <= 12; i += 1) row += EAN_R[Number(full[i])] as string;
  return [`${row}101`];
}
