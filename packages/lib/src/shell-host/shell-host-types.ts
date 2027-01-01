import type { ShellLayoutConfig } from '../shell-layout';

/** Where the omnibar (command palette button) lives. Mirrors the
 * `general.omnibarLocation` setting. */
export type OmnibarLocation = 'header' | 'statusbar' | 'activity-bar' | 'hidden' | 'floating';

/** Dockview tab label mode. Mirrors `appearance.tabDisplay`. */
export type TabDisplay = 'icon' | 'icon-text' | 'text';

/**
 * The client shell's half of the settings/toolbar engines, registered by
 * the client at startup (register-shell-host in the client store): the
 * app store and i18n instance stay in the client, lib never imports
 * them (multipackage plan dependency direction). Every member has a
 * no-op/null default, so lib code degrades gracefully before/without
 * registration (plugin tests, headless resolvers).
 */
export interface ShellHost {
  activePanelId: () => string | null;
  subscribeActivePanel: (listener: (activePanelId: string | null) => void) => () => void;
  activeFilePath: (panelId: string | null | undefined) => string | null;
  dirtyFileCount: () => number;
  setResolvedTheme: (theme: 'dark' | 'light') => void;
  resolvedTheme: () => 'dark' | 'light';
  subscribeResolvedTheme: (listener: (theme: 'dark' | 'light') => void) => () => void;
  setOmnibarLocation: (location: OmnibarLocation) => void;
  omnibarLocation: () => OmnibarLocation;
  subscribeOmnibarLocation: (listener: (location: OmnibarLocation) => void) => () => void;
  setTabDisplay: (display: TabDisplay) => void;
  setPinnedPanels: (ids: string[]) => void;
  shellLayoutState: () => { config: ShellLayoutConfig; customized: boolean } | null;
  setShellLayout: (config: ShellLayoutConfig, customized: boolean) => void;
  subscribeShellLayout: (listener: (config: ShellLayoutConfig) => void) => () => void;
  selectedShellInstance: () => string | null;
  setSelectedShellInstance: (instanceId: string | null) => void;
  subscribeSelectedShellInstance: (listener: (instanceId: string | null) => void) => () => void;
  setShellEditMode: (edit: boolean) => void;
  shellEditMode: () => boolean;
  subscribeShellEditMode: (listener: (edit: boolean) => void) => () => void;
  zenMode: () => boolean;
  subscribeZenMode: (listener: (zenMode: boolean) => void) => () => void;
  omnibarVisible: () => boolean;
  subscribeOmnibarVisible: (listener: () => void) => () => void;
  openAuthDialog: () => void;
  /** Open/reveal a shell panel by id (layout subsystem, registered by the client). */
  openPanel: (id: string) => void;
  /** Translate a key outside React (i18n instance stays in the client). */
  translate: (key: string) => string;
  language: () => string | undefined;
  ensureLanguage: (code: string) => Promise<void> | void;
}
