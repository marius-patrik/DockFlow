import { registerAppearanceHost } from '@dockflow/plugin-appearance/components/appearance-host/register-appearance-host';
import { SettingsPanel } from '@dockflow/plugin-preferences/components/SettingsPanel';
import './register-preferences-host';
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
