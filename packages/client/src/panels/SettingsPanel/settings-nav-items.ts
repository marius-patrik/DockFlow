import type { SettingsNavItem } from '@/components/settings/SettingsNav';
import { sectionBelongsToSurface } from '@/lib/section-belongs-to-surface';
import { type SettingsNavGrouping, settingsIntentGroup } from '@/lib/settings-intent-group';
import { settingsIntentRank } from '@/lib/settings-intent-rank';
import { SETTINGS_SCHEMA } from '@/lib/settings-schema';
import type { SettingsSurface } from '@/lib/settings-surface';
import { surfaceTitle } from '@/lib/surface-title';
import { viewBelongsToSurface } from '@/lib/view-belongs-to-surface';
import { useAppStore } from '@/store/app-store';
import { prefetchContextMenuEditor } from './prefetch-context-menu-editor';
import { prefetchJsonView } from './prefetch-json-view';
import { prefetchLanguageServers } from './prefetch-language-servers';
import { prefetchPlugins } from './prefetch-plugins';
import { prefetchProfileEditor } from './prefetch-profile-editor';
import { prefetchThemeEditor } from './prefetch-theme-editor';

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
      prefetch: prefetchProfileEditor,
    },
    {
      id: 'view-theme',
      group: 'Customise',
      label: 'Theme',
      active: tab === 'theme',
      onSelect: () => setTab('theme'),
      prefetch: prefetchThemeEditor,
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
      prefetch: prefetchContextMenuEditor,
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
      prefetch: prefetchLanguageServers,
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
      onSelect: () => useAppStore.getState().setShellEditMode(true),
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
      prefetch: prefetchJsonView,
    },
  ].filter(
    (item) =>
      item.id.startsWith('section-') ||
      (item.id === 'view-shell-layout'
        ? surface === 'appearance'
        : viewBelongsToSurface(item.id.replace('view-', ''), surface)),
  );
}
