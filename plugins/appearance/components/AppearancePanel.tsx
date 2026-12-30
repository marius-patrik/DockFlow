import { getAppearanceHost } from './appearance-host/get-appearance-host';

/**
 * Appearance tab: every appearance setting in one place — Layout and
 * Appearance form sections, Profiles & themes, Theme variables, Pinned
 * panels, Window rules and shell-layout editing (nav entry enters layout
 * edit mode). Preferences holds everything else; nothing is duplicated.
 * The shared editor core is the Preferences plugin's; it reaches this
 * panel through the appearance host registry (plugins never import
 * each other), registered by the client before the panel loads.
 */
export function AppearancePanel() {
  const { SettingsEditor } = getAppearanceHost();
  return <SettingsEditor surface="appearance" />;
}
