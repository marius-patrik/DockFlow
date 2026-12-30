import { describe, expect, test } from 'bun:test';
import { validatePluginManifest } from '@dockflow/plugin-image/functions/image-automation';
import {
  compareVersions,
  missingPermissions,
  pluginLifecycle,
  SCRIPT_API_AREAS,
  scriptApiSummary,
  searchScriptApi,
} from '@dockflow/plugin-image/functions/image-scripting';
import { blankLayer, createDocument } from '../../../packages/server/src/image-core';
import {
  runImageScript,
  runPlugin,
  verifyScriptApi,
} from '../../../packages/server/src/image-scripting';

const manifest = {
  id: 'probe',
  name: 'Probe',
  version: '1.0.0',
  kind: 'filter',
  steps: [{ kind: 'adjust', invert: true }],
};

describe('image scripting catalogue (§37)', () => {
  test('areas cover the §37 surface with honest status members', () => {
    const ids = SCRIPT_API_AREAS.map((a) => a.id);
    for (const id of [
      'application',
      'document',
      'layer',
      'selection',
      'channel-path',
      'guides-artboards',
      'history-comps',
      'metadata',
      'events',
      'plugins',
      'generator-droplet',
    ])
      expect(ids).toContain(id);
    const summary = scriptApiSummary();
    expect(summary.members).toBeGreaterThan(50);
    expect(summary.available).toBeGreaterThan(summary.status);
    expect(summary.permissions).toContain('document.write');
  });

  test('search folds diacritics and finds members', () => {
    expect(searchScriptApi('selection').some((a) => a.id === 'selection')).toBe(true);
    expect(searchScriptApi('artboard').some((a) => a.id === 'guides-artboards')).toBe(true);
    expect(searchScriptApi('zzz-no-match')).toHaveLength(0);
  });
});

describe('plugin manifest v2 + lifecycle', () => {
  test('legacy manifest normalises apiVersion + required permissions', () => {
    const { plugin, errors } = validatePluginManifest(manifest);
    expect(errors).toEqual([]);
    expect(plugin?.apiVersion).toBe('1.0.0');
    expect(plugin?.permissions).toEqual(['document.read', 'document.write']);
    expect(plugin?.enabled).toBe(true);
  });

  test('unsupported apiVersion, unknown and missing permissions refused', () => {
    expect(validatePluginManifest({ ...manifest, apiVersion: '2.0.0' }).errors.join(' ')).toContain(
      'not supported',
    );
    expect(
      validatePluginManifest({ ...manifest, permissions: ['document.read', 'root'] }).errors.join(
        ' ',
      ),
    ).toContain('unknown permission');
    expect(
      validatePluginManifest({ ...manifest, permissions: ['document.read'] }).errors.join(' '),
    ).toContain('must declare permission document.write');
  });

  test('lifecycle install/update/remove/enable/disable with version checks', () => {
    const { plugin } = validatePluginManifest(manifest);
    let list = pluginLifecycle([], { op: 'install', plugin: plugin! }).plugins;
    expect(() => pluginLifecycle(list, { op: 'install', plugin: plugin! })).toThrow(
      'already installed',
    );
    expect(() =>
      pluginLifecycle(list, { op: 'update', plugin: { ...plugin!, version: '1.0.0' } }),
    ).toThrow('not newer');
    list = pluginLifecycle(list, {
      op: 'update',
      plugin: { ...plugin!, version: '1.2.0' },
    }).plugins;
    expect(list[0]?.version).toBe('1.2.0');
    list = pluginLifecycle(list, { op: 'disable', pluginId: 'probe' }).plugins;
    expect(list[0]?.enabled).toBe(false);
    list = pluginLifecycle(list, { op: 'enable', pluginId: 'probe' }).plugins;
    expect(list[0]?.enabled).toBe(true);
    expect(compareVersions('1.10.0', '1.2.0')).toBeGreaterThan(0);
    expect(missingPermissions({ ...plugin!, permissions: [] })).toEqual([
      'document.read',
      'document.write',
    ]);
    list = pluginLifecycle(list, { op: 'remove', pluginId: 'probe' }).plugins;
    expect(list).toHaveLength(0);
  });
});

describe('script engine', () => {
  test('every catalogue area passes its fixture probe', async () => {
    const result = await verifyScriptApi();
    expect(result.failed).toBe(0);
    expect(result.passed).toBe(result.total);
    expect(result.total).toBeGreaterThanOrEqual(12);
  });

  test('failing script leaves the document untouched (atomic clone)', async () => {
    const doc = await createDocument('atomic', 32, 32, { background: 'white' });
    const before = JSON.stringify(doc);
    await expect(
      runImageScript(
        doc,
        `app.activeDocument.addLayer('Nope'); app.activeDocument.layer('missing').rename('x');`,
      ),
    ).rejects.toThrow();
    expect(JSON.stringify(doc)).toBe(before);
  });

  test('object model writes persist: guide, channel, metadata, layer state', async () => {
    const doc = await createDocument('model', 48, 32, { background: 'white' });
    doc.layers.push(await blankLayer(doc, 'Paint'));
    const r = await runImageScript(
      doc,
      `const d = app.activeDocument;
       d.addGuide('horizontal', 8);
       d.selection.selectRect(2, 2, 10, 10);
       d.saveSelectionAsChannel('Mask');
       d.setMetadata({ title: 'Model' });
       d.layer('Paint').setBlendMode('screen');`,
    );
    expect(r.doc.guides).toHaveLength(1);
    expect(r.doc.channels?.[0]?.name).toBe('Mask');
    expect(r.doc.metadata?.title).toBe('Model');
    expect(r.doc.layers.find((l) => l.name === 'Paint')?.blendMode).toBe('screen');
    expect(r.operations).toContain('saveSelectionChannel');
  });

  test('plugin permission denial and crash isolation', async () => {
    const doc = await createDocument('plugin', 32, 32, { background: 'white' });
    const { plugin } = validatePluginManifest(manifest);
    const denied = await runPlugin(doc, { ...plugin!, permissions: ['document.read'] });
    expect(denied.ok).toBe(false);
    expect(denied.doc).toBe(doc);
    const crashed = await runPlugin(doc, {
      ...plugin!,
      steps: [{ kind: 'renameLayer', layerName: 'ghost', newName: 'x' }],
    });
    expect(crashed.ok).toBe(false);
    expect(crashed.doc).toBe(doc);
    const ran = await runPlugin(doc, plugin!);
    expect(ran.ok).toBe(true);
  });
});
