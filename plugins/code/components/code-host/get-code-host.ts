import { codeHostState } from './code-host-state';
import type { CodeHost } from './code-host-types';

/** The registered code host, or the signed-out defaults. */
export function getCodeHost(): CodeHost {
  return codeHostState.host;
}
