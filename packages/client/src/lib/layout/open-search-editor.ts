import { normalizeSearchEditorSpec } from '@dockflow/plugin-explorer/functions/workspace-search/normalize-search-editor-spec';
import type { SearchEditorSpec } from '@dockflow/plugin-explorer/functions/workspace-search/search-editor-spec';
import { searchEditorTitle } from '@dockflow/plugin-explorer/functions/workspace-search/search-editor-title';
import { getSettingsValues } from '@/lib/get-settings-values';
import {
  EDITOR_FILE_TAB,
  SEARCH_EDITOR_COMPONENT,
  SEARCH_EDITOR_PREFIX,
} from '@/lib/layout/panel-registry';
import { openTargetGroup } from './open-target-group';
import { withinGroup } from './panels-within-group';
import { api } from './set-api';
import { syncStore } from './sync-store';

/**
 * Open a new search editor tab (VS Code §10). The spec travels in
 * Dockview params so the tab restores with the layout; the panel
 * mirrors edits to localStorage per panel id. Without a spec, the
 * context-lines default comes from
 * `search.searchEditor.defaultNumberOfContextLines`.
 */
export function openSearchEditor(spec?: Partial<SearchEditorSpec>) {
  if (!api) return;
  const setting = getSettingsValues()['search.searchEditor.defaultNumberOfContextLines'];
  const normalized = normalizeSearchEditorSpec(
    spec ?? {},
    typeof setting === 'number' && Number.isFinite(setting) ? setting : 1,
  );
  const id = `${SEARCH_EDITOR_PREFIX}${crypto.randomUUID()}`;
  const target = openTargetGroup();
  api.addPanel({
    id,
    component: SEARCH_EDITOR_COMPONENT,
    tabComponent: EDITOR_FILE_TAB,
    title: searchEditorTitle(normalized),
    params: { spec: normalized },
    ...(target ? { position: withinGroup(target) } : {}),
  });
  syncStore();
}
