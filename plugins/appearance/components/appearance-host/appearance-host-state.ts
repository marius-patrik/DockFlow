import type { AppearanceHost } from './appearance-host-types';

const EmptyEditor = () => null;

/** Mutable registry behind register/get (one module, so every plugin
 * consumer shares the single registered host). */
export const appearanceHostState: { host: AppearanceHost } = {
  host: { SettingsEditor: EmptyEditor },
};
