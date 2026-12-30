import {
  type SettingsNavGrouping,
  settingsIntentGroup,
  settingsIntentRank,
} from '@dockflow/lib/settings-intent-group';
import { SETTINGS_SCHEMA } from '@dockflow/lib/settings-schema';
import {
  type SettingsSurface,
  sectionBelongsToSurface,
  surfaceTitle,
  viewBelongsToSurface,
} from '@dockflow/lib/settings-surface';
import { setShellEditMode } from '@dockflow/lib/shell-host/set-shell-edit-mode';
import {
  prefetchContextMenuEditor,
  prefetchJsonView,
  prefetchLanguageServers,
  prefetchPlugins,
  prefetchProfileEditor,
  prefetchThemeEditor,
} from './lazy-editors';
import type { SettingsNavItem } from './SettingsNav';

/**
 * Settings/Appearance navigation items (ratchet split from
 * use-settings-panel): schema sections for the surface plus the
 * customise/advanced views, filtered to the owning surface.
 */
export function settingsNavItems({
  surface,
  grouping,
  tab,
  query,
  activeSectionId,
  isModified,
  isOwner,
  setSearch,
  setSectionId,
  setTab,
}: {
  surface: SettingsSurface;
  grouping: SettingsNavGrouping;
  tab: string;
  query: string;
  activeSectionId: string | undefined;
  isModified: (key: string) => boolean;
  isOwner: boolean | undefined;
  setSearch: (value: string) => void;
  setSectionId: (value: string) => void;
  setTab: (value: string) => void;
}): SettingsNavItem[] {
  return [
    ...SETTINGS_SCHEMA.sections
      .filter((section) => sectionBelongsToSurface(section.id, surface))
      // Grouped by user intent by default (UX §15): stable sort into
      // intent-group order so each group header renders once, sections
      // keep schema order inside their group. The grouping setting can
      // flatten to schema order or sort alphabetically instead.
      .sort((a, b) =>
        grouping === 'intent'
          ? settingsIntentRank(a.id) - settingsIntentRank(b.id)
          : grouping === 'alphabetical'
            ? a.title.localeCompare(b.title)
            : 0,
      )
      .map((section) => ({
        id: `section-${section.id}`,
        label: section.title,
        group: grouping === 'intent' ? settingsIntentGroup(section.id) : surfaceTitle(surface),
        modifiedCount: section.fields.filter((field) => isModified(field.key)).length,
        active: tab === 'form' && !query && activeSectionId === section.id,
        onSelect: () => {
          setSearch('');
          setSectionId(section.id);
          setTab('form');
        },
      })),
    {
      id: 'view-profiles',
      group: 'Customise',
      label: 'Profiles & themes',
      active: tab === 'profiles',
      onSelect: () => setTab('profiles'),
      prefetch: () => getPreferencesHost().prefetchSubEditors.profileEditor(),
    },
    {
      id: 'view-theme',
      group: 'Customise',
      label: 'Theme',
      active: tab === 'theme',
      onSelect: () => setTab('theme'),
      prefetch: () => getPreferencesHost().prefetchSubEditors.themeEditor(),
    },
    {
      id: 'view-pinned',
      group: 'Customise',
      label: 'Pinned panels',
      active: tab === 'pinned',
      onSelect: () => setTab('pinned'),
    },
    {
      id: 'view-keybindings',
      group: 'Customise',
      label: 'Keybindings',
      active: tab === 'keybindings',
      onSelect: () => setTab('keybindings'),
    },
    {
      id: 'view-window-rules',
      group: 'Customise',
      label: 'Window rules',
      active: tab === 'window-rules',
      onSelect: () => setTab('window-rules'),
    },
    {
      id: 'view-context-menu',
      group: 'Customise',
      label: 'Context menu',
      active: tab === 'context-menu',
      onSelect: () => setTab('context-menu'),
      prefetch: () => getPreferencesHost().prefetchSubEditors.contextMenuEditor(),
    },
    {
      id: 'view-workspaces',
      group: 'Advanced',
      label: 'Workspaces',
      active: tab === 'workspaces',
      onSelect: () => setTab('workspaces'),
    },
    ...(isOwner
      ? [
          {
            id: 'view-host-access',
            group: 'Advanced',
            label: 'Host access',
            active: tab === 'host-access',
            onSelect: () => setTab('host-access'),
          },
        ]
      : []),
    {
      id: 'view-account',
      group: 'Advanced',
      label: 'Account',
      active: tab === 'account',
      onSelect: () => setTab('account'),
    },
    {
      id: 'view-remote-servers',
      group: 'Advanced',
      label: 'Remote servers',
      active: tab === 'remote-servers',
      onSelect: () => setTab('remote-servers'),
    },
    {
      id: 'view-language-servers',
      group: 'Advanced',
      label: 'Language servers',
      active: tab === 'language-servers',
      onSelect: () => setTab('language-servers'),
      prefetch: () => getPreferencesHost().prefetchSubEditors.languageServers(),
    },
    {
      id: 'view-plugins',
      group: 'Advanced',
      label: 'Plugins',
      active: tab === 'plugins',
      onSelect: () => setTab('plugins'),
      prefetch: prefetchPlugins,
    },
    {
      id: 'view-shell-layout',
      group: 'Customise',
      label: 'Edit shell layout',
      active: false,
      onSelect: () => setShellEditMode(true),
    },
    {
      id: 'view-history',
      group: 'Advanced',
      label: 'History',
      active: tab === 'history',
      onSelect: () => setTab('history'),
    },
    {
      id: 'view-json',
      group: 'Advanced',
      label: 'JSON values',
      active: tab === 'json',
      onSelect: () => setTab('json'),
      prefetch: () => getPreferencesHost().prefetchSubEditors.jsonView(),
    },
  ].filter(
    (item) =>
      item.id.startsWith('section-') ||
      (item.id === 'view-shell-layout'
        ? surface === 'appearance'
        : viewBelongsToSurface(item.id.replace('view-', ''), surface)),
  );
}
