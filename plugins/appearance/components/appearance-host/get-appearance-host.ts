import { appearanceHostState } from './appearance-host-state';
import type { AppearanceHost } from './appearance-host-types';

/** The registered appearance host, or the no-op defaults. */
export function getAppearanceHost(): AppearanceHost {
  return appearanceHostState.host;
}
