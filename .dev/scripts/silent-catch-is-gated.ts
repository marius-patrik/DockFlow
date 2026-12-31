import { GATED_SCOPES } from './silent-catch';

export function isGated(file: string): boolean {
  return GATED_SCOPES.some((scope) => file === scope || file.startsWith(scope));
}
