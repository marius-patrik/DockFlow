import { SettingsPanel } from './SettingsPanel';

/**
 * Appearance tab: every appearance setting in one place — Layout and
 * Appearance form sections, Profiles & themes, Theme variables, Pinned
 * panels, Window rules and shell-layout editing (nav entry enters layout
 * edit mode). Preferences holds everything else; nothing is duplicated.
 */
export function AppearancePanel() {
  return <SettingsPanel surface="appearance" />;
}
