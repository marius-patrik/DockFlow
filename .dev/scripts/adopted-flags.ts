import { STRICT_PLUS_FLAGS } from './strict-plus';

export function adoptedFlags(tsconfigText: string): Set<string> {
  const adopted = new Set<string>();
  for (const flag of STRICT_PLUS_FLAGS) {
    if (new RegExp(`"${flag}"\\s*:\\s*true`).test(tsconfigText)) adopted.add(flag);
  }
  return adopted;
}
