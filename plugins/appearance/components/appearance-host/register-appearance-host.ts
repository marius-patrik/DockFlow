import { appearanceHostState } from './appearance-host-state';
import type { AppearanceHost } from './appearance-host-types';

/** Register (merge) the client appearance host. Called by the client
 * glue before the Appearance panel module loads. */
export function registerAppearanceHost(partial: Partial<AppearanceHost>): void {
  appearanceHostState.host = { ...appearanceHostState.host, ...partial };
}
