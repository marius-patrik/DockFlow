import { EQUATION_CONTEXTS } from './equations';

export function equationAllowedIn(context: string): boolean {
  return (EQUATION_CONTEXTS as readonly string[]).includes(context);
}
