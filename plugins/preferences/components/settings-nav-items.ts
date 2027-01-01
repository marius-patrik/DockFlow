import { SETTINGS_APP_VIEWS } from '@dockflow/lib/settings-app';
import {
  type SettingsNavGrouping,
  settingsIntentGroup,
  settingsIntentRank,
} from '@dockflow/lib/settings-intent-group';
import { SETTINGS_SCHEMA } from '@dockflow/lib/settings-schema';
import { setShellEditMode } from '@dockflow/lib/shell-host/set-shell-edit-mode';
import {
  prefetchContextMenuEditor,
  prefetchJsonView,
  prefetchLanguageServers,
  prefetchLayoutEditor,
  prefetchPlugins,
  prefetchProfileEditor,
  prefetchThemeEditor,
} from './lazy-editors';
import type { SettingsNavItem } from './SettingsNav';

/** Hover/focus prefetch per view id; views without an entry are
 *  already in the Settings chunk. Keyed by the canonical view ids
 *  (`SETTINGS_APP_VIEWS`), never a second view list. */
const VIEW_PREFETCH: Record<string, (() => void) | undefined> = {
  profiles: prefetchProfileEditor,
  theme: prefetchThemeEditor,
  'layout-editor': prefetchLayoutEditor,
  'context-menu': prefetchContextMenuEditor,
  'language-servers': prefetchLanguageServers,
  plugins: prefetchPlugins,
  json: prefetchJsonView,
};

/**
 * Settings app navigation items: every schema section (Appearance and
 * Layout sections included — one app, no partition) plus every view
 * from the canonical definition (`SETTINGS_APP_VIEWS`).
 */
export function settingsNavItems({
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
    ...[...SETTINGS_SCHEMA.sections]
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
        group: grouping === 'intent' ? settingsIntentGroup(section.id) : 'Preferences',
        modifiedCount: section.fields.filter((field) => isModified(field.key)).length,
        active: tab === 'form' && !query && activeSectionId === section.id,
        onSelect: () => {
          setSearch('');
          setSectionId(section.id);
          setTab('form');
        },
      })),
    ...SETTINGS_APP_VIEWS.filter((view) => view.id !== 'form')
      .filter((view) => !view.ownerOnly || isOwner)
      .map((view) => ({
        id: `view-${view.id}`,
        group: view.group,
        label: view.label,
        active: tab === view.id,
        prefetch: VIEW_PREFETCH[view.id],
        onSelect: () => {
          setTab(view.id);
          // The Layout editor view edits the live shell: entering it
          // enters shell layout edit mode (regions expand/selectable,
          // palette drags land on the chrome). Leaving the view or
          // pressing Esc exits edit mode; the Settings tab stays.
          if (view.id === 'layout-editor') setShellEditMode(true);
        },
      })),
  ];
}
