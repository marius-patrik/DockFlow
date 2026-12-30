import { threeDHostState } from './3d-host-state';
import type { ThreeDHost } from './3d-host-types';

/** The registered 3D host, or the signed-out/local-only defaults. */
export function getThreeDHost(): ThreeDHost {
  return threeDHostState.host;
}
