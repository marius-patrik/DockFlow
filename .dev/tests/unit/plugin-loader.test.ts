import { afterEach, describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { EMPTY_PLUGIN_SCOPE_STATE } from '@dockflow/lib/plugin';
import { availablePluginIds } from '../../../packages/server/src/available-plugin-ids';
import { pluginCatalog } from '../../../packages/server/src/plugin-catalog';
import { pluginDiagnostics } from '../../../packages/server/src/plugin-diagnostics';
import { scanPluginFolders } from '../../../packages/server/src/plugin-scan';
import { reloadPluginsForInstallState } from '../../../packages/server/src/reload-plugins-for-install-state';
import { startPluginLoader } from '../../../packages/server/src/start-plugin-loader';

// Folder scanner + server loader (Cordis plan D4 + runtime
// drop-ins, issue #570): the folder is the source of truth,
// persisted install state layers enable/order on top, failure is
// per-entry with a named diagnostic, and reload re-composes when
// folders or state change.

const roots: string[] = [];

function fixture(): { inTreeRoot: string; dataRoot: string } {
  const root = mkdtempSync(path.join(tmpdir(), 'dockflow-plugins-'));
  roots.push(root);
  return { inTreeRoot: path.join(root, 'plugins'), dataRoot: path.join(root, '.data/plugins') };
}

function writePlugin(
  root: string,
  id: string,
  manifest: Record<string, unknown>,
  entrySource?: string,
): void {
  const folder = path.join(root, id);
  mkdirSync(folder, { recursive: true });
  writeFileSync(path.join(folder, 'manifest.json'), JSON.stringify(manifest));
  if (entrySource !== undefined) {
    const entry = (manifest.entry ?? manifest.serverEntry) as string;
    writeFileSync(path.join(folder, entry), entrySource);
  }
}

const dropIn = (id: string) => ({ id, title: id, version: '0.1.0', entry: 'index.ts' });
const entryFor = (id: string) =>
  `export default { name: ${JSON.stringify(id)}, apply: () => () => {} };\n`;

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('scanPluginFolders', () => {
  test('missing roots scan empty; folders sort in-tree first, then drop-ins', () => {
    const { inTreeRoot, dataRoot } = fixture();
    expect(scanPluginFolders({ inTreeRoot, dataRoot })).toEqual([]);
    writePlugin(dataRoot, 'zeta', dropIn('zeta'), entryFor('zeta'));
    writePlugin(dataRoot, 'alpha', dropIn('alpha'), entryFor('alpha'));
    writePlugin(
      inTreeRoot,
      'core-pdf',
      {
        id: 'core-pdf',
        title: 'PDF',
        version: '0.1.0',
        clientEntry: null,
        serverEntry: 'server.ts',
      },
      entryFor('core-pdf'),
    );
    const scanned = scanPluginFolders({ inTreeRoot, dataRoot });
    expect(scanned.map((found) => `${found.source}:${found.folderId}`)).toEqual([
      'in-tree:core-pdf',
      'data:alpha',
      'data:zeta',
    ]);
    expect(scanned[0]?.manifest?.serverEntry).toBe('server.ts');
    expect(scanned[1]?.manifest?.clientEntry).toBeNull();
  });

  test('unreadable manifest and missing entry are scan facts, not throws', () => {
    const { inTreeRoot, dataRoot } = fixture();
    mkdirSync(path.join(dataRoot, 'no-manifest'), { recursive: true });
    writePlugin(dataRoot, 'hollow', dropIn('hollow'));
    const scanned = scanPluginFolders({ inTreeRoot, dataRoot });
    expect(scanned.map((found) => found.folderId)).toEqual(['hollow', 'no-manifest']);
    expect(scanned[0]?.missingEntries).toEqual(['index.ts']);
    expect(scanned[1]?.manifestError).toBe('manifest.json is missing');
  });
});

describe('startPluginLoader', () => {
  test('composes availability, enables enabled drop-ins, names diagnostics', async () => {
    const { inTreeRoot, dataRoot } = fixture();
    writePlugin(dataRoot, 'hello', dropIn('hello'), entryFor('hello'));
    writePlugin(dataRoot, 'off', dropIn('off'), entryFor('off'));
    writePlugin(dataRoot, 'broken', dropIn('broken'), 'export default { nope: true };\n');
    mkdirSync(path.join(dataRoot, 'no-manifest'), { recursive: true });
    const logs: string[] = [];
    const loader = await startPluginLoader({
      inTreeRoot,
      dataRoot,
      installState: { enabled: { off: false }, order: ['hello'] },
      log: (message) => logs.push(message),
    });
    try {
      expect(availablePluginIds()).toEqual(['broken', 'hello', 'off']);
      expect(
        loader.index.entries.map(({ id, enabled, loadIndex }) => ({ id, enabled, loadIndex })),
      ).toEqual([
        { id: 'hello', enabled: true, loadIndex: 0 },
        { id: 'broken', enabled: true, loadIndex: 1 },
        { id: 'off', enabled: false, loadIndex: 2 },
      ]);
      expect(loader.diagnostics.map(({ pluginId, reason }) => ({ pluginId, reason }))).toEqual([
        { pluginId: 'no-manifest', reason: 'manifest.json is missing' },
        {
          pluginId: 'broken',
          reason: 'entry must default-export the plugin shape { name, inject?, apply }',
        },
      ]);
      expect(pluginDiagnostics()).toEqual(loader.diagnostics);
      expect(logs).toContain('[plugins] enabled hello (data)');
      expect(logs.at(-1)).toBe('[plugins] available: hello, broken, off; enabled: hello');
    } finally {
      await loader.dispose();
    }
    expect(availablePluginIds()).toEqual([]);
    expect(pluginDiagnostics()).toEqual([]);
  });

  test('reload picks up a new folder and a persisted disable, restoring on re-add', async () => {
    const { inTreeRoot, dataRoot } = fixture();
    writePlugin(dataRoot, 'hello', dropIn('hello'), entryFor('hello'));
    const logs: string[] = [];
    const loader = await startPluginLoader({
      inTreeRoot,
      dataRoot,
      installState: EMPTY_PLUGIN_SCOPE_STATE,
      log: (message) => logs.push(message),
    });
    try {
      writePlugin(dataRoot, 'later', dropIn('later'), entryFor('later'));
      await loader.reload({ enabled: { hello: false }, order: [] });
      expect(availablePluginIds()).toEqual(['hello', 'later']);
      expect(logs).toContain('[plugins] disabled hello');
      expect(logs).toContain('[plugins] enabled later (data)');

      rmSync(path.join(dataRoot, 'later'), { recursive: true, force: true });
      await loader.reload({ enabled: { hello: false, later: false }, order: ['later'] });
      expect(availablePluginIds()).toEqual(['hello']);

      writePlugin(dataRoot, 'later', dropIn('later'), entryFor('later'));
      const restored = await loader.reload({
        enabled: { hello: false, later: false },
        order: ['later'],
      });
      expect(
        restored.entries.map(({ id, enabled, loadIndex }) => ({ id, enabled, loadIndex })),
      ).toEqual([
        { id: 'later', enabled: false, loadIndex: 0 },
        { id: 'hello', enabled: false, loadIndex: 1 },
      ]);
    } finally {
      await loader.dispose();
    }
  });

  test('catalog lists manifest facts and install reload applies enable edits live', async () => {
    const { inTreeRoot, dataRoot } = fixture();
    writePlugin(
      dataRoot,
      'hello',
      { ...dropIn('hello'), provides: ['greeting'], permissions: ['net'] },
      entryFor('hello'),
    );
    const loader = await startPluginLoader({
      inTreeRoot,
      dataRoot,
      installState: EMPTY_PLUGIN_SCOPE_STATE,
      log: () => {},
    });
    try {
      expect(pluginCatalog()).toEqual([
        {
          id: 'hello',
          title: 'hello',
          version: '0.1.0',
          source: 'data',
          path: path.join(dataRoot, 'hello'),
          hasClientEntry: false,
          hasServerEntry: true,
          serverRunning: true,
          inject: [],
          provides: ['greeting'],
          permissions: ['net'],
        },
      ]);
      // The plugins.* install edit path: persisted state re-composes
      // the loader without a restart or folder change.
      expect(
        await reloadPluginsForInstallState({ enabled: { hello: false }, order: [] }),
      ).toBeNull();
      expect(pluginCatalog()[0]?.serverRunning).toBe(false);
      expect(
        await reloadPluginsForInstallState({ enabled: { hello: true }, order: [] }),
      ).toBeNull();
      expect(pluginCatalog()[0]?.serverRunning).toBe(true);
    } finally {
      await loader.dispose();
    }
    expect(pluginCatalog()).toEqual([]);
    expect(await reloadPluginsForInstallState(EMPTY_PLUGIN_SCOPE_STATE)).toBeNull();
  });
});

describe('startPluginLoader drop-in editing', () => {
  test('editing a drop-in reloads its entry and sibling imports', async () => {
    const { inTreeRoot, dataRoot } = fixture();
    const events: string[] = [];
    (globalThis as { __pluginEvents?: string[] }).__pluginEvents = events;
    const entry = (id: string) =>
      `import { version } from './version.ts';\n` +
      `export default { name: ${JSON.stringify(id)}, apply: () => {\n` +
      `  globalThis.__pluginEvents.push(${JSON.stringify(id)} + ':apply:' + version);\n` +
      `  return () => globalThis.__pluginEvents.push(${JSON.stringify(id)} + ':dispose:' + version);\n` +
      `} };\n`;
    writePlugin(dataRoot, 'hello', dropIn('hello'), entry('hello'));
    writeFileSync(path.join(dataRoot, 'hello', 'version.ts'), `export const version = 'v1';\n`);
    writePlugin(dataRoot, 'steady', dropIn('steady'), entry('steady'));
    writeFileSync(path.join(dataRoot, 'steady', 'version.ts'), `export const version = 'v1';\n`);
    const loader = await startPluginLoader({
      inTreeRoot,
      dataRoot,
      installState: { enabled: {}, order: ['hello', 'steady'] },
      log: () => {},
    });
    try {
      expect(events).toEqual(['hello:apply:v1', 'steady:apply:v1']);
      // Edit only the sibling module: the cached module graph must
      // not win, and plugins after the edited one re-apply in
      // load order while nothing before it restarts.
      writeFileSync(path.join(dataRoot, 'hello', 'version.ts'), `export const version = 'v2';\n`);
      await loader.reload({ enabled: {}, order: ['hello', 'steady'] });
      expect(events).toEqual([
        'hello:apply:v1',
        'steady:apply:v1',
        'steady:dispose:v1',
        'hello:dispose:v1',
        'hello:apply:v2',
        'steady:apply:v1',
      ]);
      expect(pluginCatalog().map(({ id, serverRunning }) => ({ id, serverRunning }))).toEqual([
        { id: 'hello', serverRunning: true },
        { id: 'steady', serverRunning: true },
      ]);
      // A broken edit names a diagnostic and stops the plugin;
      // fixing the file and reloading brings it back.
      writeFileSync(path.join(dataRoot, 'hello', 'index.ts'), 'export default { nope: true };\n');
      await loader.reload({ enabled: {}, order: ['hello', 'steady'] });
      expect(loader.diagnostics).toEqual([
        {
          pluginId: 'hello',
          paths: [path.join(dataRoot, 'hello')],
          reason: 'entry must default-export the plugin shape { name, inject?, apply }',
        },
      ]);
      writeFileSync(path.join(dataRoot, 'hello', 'index.ts'), entry('hello'));
      await loader.reload({ enabled: {}, order: ['hello', 'steady'] });
      expect(loader.diagnostics).toEqual([]);
      expect(events.at(-2)).toBe('hello:apply:v2');
      expect(events.at(-1)).toBe('steady:apply:v1');
    } finally {
      await loader.dispose();
      delete (globalThis as { __pluginEvents?: string[] }).__pluginEvents;
    }
  });

  test('reordering load order re-applies running plugins in the new order', async () => {
    const { inTreeRoot, dataRoot } = fixture();
    const events: string[] = [];
    (globalThis as { __pluginEvents?: string[] }).__pluginEvents = events;
    const entry = (id: string) =>
      `export default { name: ${JSON.stringify(id)}, apply: () => {\n` +
      `  globalThis.__pluginEvents.push(${JSON.stringify(id)} + ':apply');\n` +
      `  return () => globalThis.__pluginEvents.push(${JSON.stringify(id)} + ':dispose');\n` +
      `} };\n`;
    writePlugin(dataRoot, 'alpha', dropIn('alpha'), entry('alpha'));
    writePlugin(dataRoot, 'beta', dropIn('beta'), entry('beta'));
    const loader = await startPluginLoader({
      inTreeRoot,
      dataRoot,
      installState: { enabled: {}, order: ['alpha', 'beta'] },
      log: () => {},
    });
    try {
      expect(events).toEqual(['alpha:apply', 'beta:apply']);
      await loader.reload({ enabled: {}, order: ['beta', 'alpha'] });
      expect(events).toEqual([
        'alpha:apply',
        'beta:apply',
        'beta:dispose',
        'alpha:dispose',
        'beta:apply',
        'alpha:apply',
      ]);
      // Concurrent reloads serialize and converge on the last state.
      await Promise.all([
        loader.reload({ enabled: { alpha: false }, order: ['beta', 'alpha'] }),
        loader.reload({ enabled: {}, order: ['alpha', 'beta'] }),
      ]);
      expect(events.slice(-4)).toEqual([
        'alpha:dispose',
        'beta:dispose',
        'alpha:apply',
        'beta:apply',
      ]);
      expect(pluginCatalog().every((plugin) => plugin.serverRunning)).toBe(true);
    } finally {
      await loader.dispose();
      delete (globalThis as { __pluginEvents?: string[] }).__pluginEvents;
    }
  });

  test('a symlinked drop-in folder is available and loads', async () => {
    const { inTreeRoot, dataRoot } = fixture();
    const elsewhere = path.join(path.dirname(path.dirname(dataRoot)), 'elsewhere');
    writePlugin(elsewhere, 'linked', dropIn('linked'), entryFor('linked'));
    mkdirSync(dataRoot, { recursive: true });
    symlinkSync(path.join(elsewhere, 'linked'), path.join(dataRoot, 'linked'), 'junction');
    symlinkSync(path.join(elsewhere, 'gone'), path.join(dataRoot, 'broken-link'), 'junction');
    const loader = await startPluginLoader({
      inTreeRoot,
      dataRoot,
      installState: EMPTY_PLUGIN_SCOPE_STATE,
      log: () => {},
    });
    try {
      expect(availablePluginIds()).toEqual(['linked']);
      expect(pluginCatalog()[0]?.serverRunning).toBe(true);
      expect(loader.diagnostics).toEqual([
        {
          pluginId: 'broken-link',
          paths: [path.join(dataRoot, 'broken-link')],
          reason: 'manifest.json is missing',
        },
      ]);
    } finally {
      await loader.dispose();
    }
  });

  test('zero plugin folders boot an empty loader', async () => {
    const { inTreeRoot, dataRoot } = fixture();
    const loader = await startPluginLoader({
      inTreeRoot,
      dataRoot,
      installState: EMPTY_PLUGIN_SCOPE_STATE,
      log: () => {},
    });
    try {
      expect(loader.index).toEqual({ entries: [], diagnostics: [] });
      expect(availablePluginIds()).toEqual([]);
    } finally {
      await loader.dispose();
    }
  });
});
