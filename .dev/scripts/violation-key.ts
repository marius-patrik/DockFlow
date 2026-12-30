import type { Violation } from './import-boundaries';

export function violationKey(v: Violation): string {
  return `${v.file} -> ${v.specifier}`;
}
