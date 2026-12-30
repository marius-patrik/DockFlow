import { getAppearanceHost } from './appearance-host/get-appearance-host';

/**
 * Appearance tab: every appearance setting in one place — Layout and
 * Appearance form sections, Profiles & themes, Theme variables, Pinned
 * panels, Window rules and shell-layout editing (nav entry enters layout
 * edit mode). Preferences holds everything else; nothing is duplicated.
 * The settings surface itself is shell-owned (Preferences cluster) and
 * reaches this panel through the typed appearance host the client
 * registers before the panel loads.
 */
export function AppearancePanel() {
  const SettingsPanel = getAppearanceHost().settingsPanel;
  return <SettingsPanel surface="appearance" />;
}
