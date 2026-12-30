import type { ComponentType } from 'react';

/**
 * The client shell's half of the Appearance panel, registered by the
 * client before the panel loads (store/register-appearance-host): the
 * settings surface component (Preferences cluster, shell-owned for
 * now) rendered with the appearance surface. The theme editor itself
 * lives in this plugin and imports @dockflow/lib directly. The
 * default renders nothing, so the panel degrades before/without
 * registration (core boots with the plugin absent).
 */
export interface AppearanceHost {
  settingsPanel: ComponentType<{ surface: 'appearance' }>;
}
