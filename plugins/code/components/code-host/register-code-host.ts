import { codeHostState } from './code-host-state';
import type { CodeHost } from './code-host-types';

/** Register (merge) the client code host. Called by the client glue
 * before the Problems panel module loads. */
export function registerCodeHost(partial: Partial<CodeHost>): void {
  codeHostState.host = { ...codeHostState.host, ...partial };
}
