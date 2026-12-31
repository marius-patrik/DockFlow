/**
 * VS Code product-icon id → Dockflow panel id, as data. Importing a
 * product icon theme sets these panel mappings for the icons it
 * actually carries; every other imported icon remains available as
 * `custom:<id>` for manual mapping. No profile branches anywhere.
 */
import type { PanelId } from '@dockflow/lib/panel-ids';

// Values are PanelIds by type (#1730): 'diagram'/'repository' title
// strings previously slipped in and mapped icons to panels that do
// not exist.
export const PRODUCT_ICON_PANELS: Record<string, PanelId> = {
  files: 'files',
  'source-control': 'git',
  'git-branch': 'git',
  extensions: 'flow',
  'debug-alt': 'document',
  'run-all': 'document',
  terminal: 'terminal',
  'comment-discussion': 'agent',
  comment: 'agent',
  globe: 'browser',
  database: 'data',
  key: 'keychain',
  'settings-gear': 'settings',
  gear: 'settings',
  'file-media': 'image',
  'file-pdf': 'document',
  'file-code': 'document',
  notebook: 'document',
  graph: 'flow',
  'symbol-color': 'image',
  paintcan: 'image',
  music: 'music',
  'device-camera-video': 'video',
  play: 'video',
  mail: 'agent',
  calendar: 'data',
  search: 'files',
  account: 'settings',
  'remote-explorer': 'github',
  repo: 'github',
  github: 'github',
};
