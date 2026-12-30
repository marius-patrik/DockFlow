import { appearanceHostState } from './appearance-host-state';
import type { AppearanceHost } from './appearance-host-types';

/** The registered appearance host, or the empty-editor default. */
export function getAppearanceHost(): AppearanceHost {
  return appearanceHostState.host;
}
