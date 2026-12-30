import { registerAppearanceHost } from '@dockflow/plugin-appearance/components/appearance-host/register-appearance-host';
import { SettingsPanel } from '@/panels/SettingsPanel';
import './register-shell-host';

/**
 * Register the client shell as the Appearance plugin's host (the
 * settings surface component): the Appearance panel and theme editor
 * live in @dockflow/plugin-appearance and import @dockflow/lib
 * directly, never the client. Imported by the panel registry loaders
 * before the Appearance panel module, so registration happens before
 * it renders.
 */
registerAppearanceHost({
  settingsPanel: SettingsPanel,
});
