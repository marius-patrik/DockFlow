import { ICON_SIZE_TOKEN_CLASS, iconSizeToken } from './icon-size-token';

export function iconSizeTokenClass(size: number | undefined): string {
  return ICON_SIZE_TOKEN_CLASS[iconSizeToken(size)];
}
