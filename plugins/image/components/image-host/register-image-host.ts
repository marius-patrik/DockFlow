import { imageHostState } from './image-host-state';
import type { ImageHost } from './image-host-types';

/** Register (merge) the client image host. Called by the client glue
 * before the panel module loads. */
 * before the Image panel module loads. */
export function registerImageHost(partial: Partial<ImageHost>): void {
  imageHostState.host = { ...imageHostState.host, ...partial };
}
