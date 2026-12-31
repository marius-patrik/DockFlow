import { threeDHostState } from './3d-host-state';
import type { ThreeDHost } from './3d-host-types';

/** Register (merge) the client 3D host. Called by the client glue
 * before the 3D panel module loads. */
export function registerThreeDHost(partial: Partial<ThreeDHost>): void {
  threeDHostState.host = { ...threeDHostState.host, ...partial };
}
