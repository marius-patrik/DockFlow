import { imageHostState } from '@dockflow/lib/components/image/image-host/image-host-state';
import type { ImageHost } from '@dockflow/lib/components/image/image-host/image-host-types';

/** The registered image host, or the signed-out defaults. */
/** The registered image host, or the signed-out/local-only defaults. */
export function getImageHost(): ImageHost {
  return imageHostState.host;
}
