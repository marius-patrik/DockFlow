/**
 * Which side of its label the location selector (LocationSwitcher)
 * shows the actual selection icon — the current panel/file/workspace
 * icon, as opposed to the generic pin. Setting
 * `general.locationSwitcherIconPosition`; right is the default, only
 * an explicit `left` moves it back beside the pin.
 */
export type LocationSwitcherIconPosition = 'left' | 'right';

export function resolveLocationSwitcherIconPosition(value: unknown): LocationSwitcherIconPosition {
  return value === 'left' ? 'left' : 'right';
}
