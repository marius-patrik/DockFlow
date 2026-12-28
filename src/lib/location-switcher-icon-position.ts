/**
 * Which side of its label the location selector (LocationSwitcher)
 * shows the actual selection icon — the current panel/file/workspace
 * icon (there is no generic pin). Setting
 * `general.locationSwitcherIconPosition`; left is the default, only
 * an explicit `right` moves it after the label.
 */
export type LocationSwitcherIconPosition = 'left' | 'right';

export function resolveLocationSwitcherIconPosition(value: unknown): LocationSwitcherIconPosition {
  return value === 'right' ? 'right' : 'left';
}
