import { badRequest } from './bad-request';
import { IDENT_RE } from './driver-limits';

export function assertIdent(name: string, label: string): void {
  if (!IDENT_RE.test(name) || name.length > 63) {
    throw badRequest(`Invalid ${label} name: ${JSON.stringify(name)}`);
  }
}
