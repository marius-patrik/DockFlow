/**
 * VS Code product-icon id → Dockflow panel id, as data. Importing a
 * product icon theme sets these panel mappings for the icons it
 * actually carries; every other imported icon remains available as
 * `custom:<id>` for manual mapping. No profile branches anywhere.
 */
export const PRODUCT_ICON_PANELS: Record<string, string> = {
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
  graph: 'diagram',
  'symbol-color': 'image',
  paintcan: 'image',
  music: 'music',
  'device-camera-video': 'video',
  play: 'video',
  mail: 'agent',
  calendar: 'data',
  search: 'files',
  account: 'settings',
  'remote-explorer': 'repository',
  repo: 'repository',
  github: 'repository',
};
