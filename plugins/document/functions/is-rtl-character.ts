import { RTL_RANGES } from './core-editing';

export function isRtlCharacter(char: string): boolean {
  return RTL_RANGES.test(char);
}
