import { imageHostState } from './image-host-state';
import type { ImageHost } from './image-host-types';

/** The registered image host, or the signed-out defaults. */
export function getImageHost(): ImageHost {
  return imageHostState.host;
}
