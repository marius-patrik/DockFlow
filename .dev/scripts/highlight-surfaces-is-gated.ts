import { GATED_SCOPES } from './highlight-surfaces';

export function isGated(file: string): boolean {
  return GATED_SCOPES.some((scope) => file === scope || file.startsWith(scope));
}
