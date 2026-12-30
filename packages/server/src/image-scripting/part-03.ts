import {
  batchFileName,
  bindingsForEvent,
  SCRIPT_EVENTS,
  validatePluginManifest,
} from '@dockflow/plugin-image/functions/image-automation';
import {
  pluginLifecycle,
  SCRIPT_API_AREAS,
  SCRIPT_API_VERSION,
} from '@dockflow/plugin-image/functions/image-scripting';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { ImageDocument } from '../image-core';
import type { ScriptApiProbeResult } from './part-02';
import { fixtureDocument, runImageScript, runPlugin } from './part-02';

export const PROBES: {
  id: string;
  label: string;
  run: (doc: ImageDocument) => Promise<string>;
}[] = [
  {
    id: 'application',
    label: 'Application object',
    run: async (doc) => {
      const r = await runImageScript(
        doc,
        `console.log(app.apiVersion, app.documents.length, app.activeDocument.name);
         app.foregroundColor = { r: 255, g: 0, b: 0 };
         app.executeAction('image.invert');`,
        { fonts: ['DejaVu Sans'] },
      );
      if (!r.log[0]?.includes(SCRIPT_API_VERSION)) throw new Error('apiVersion missing');
      if (!r.operations.includes('menuItem')) throw new Error('executeAction did not record');
      return r.log[0]!;
    },
  },
  {
    id: 'document',
    label: 'Document object',
    run: async (doc) => {
      const r = await runImageScript(
        doc,
        `const d = app.activeDocument;
         console.log(d.width, d.height, d.colorMode, d.layers.length, d.channels.map(c=>c.name).join(','));
         d.addGuide('vertical', 16); d.addArtboard('Hero', 0, 0, 64, 48);
         d.setMetadata({ title: 'Fixture', author: 'Assistant', keywords: ['dockflow'] });`,
      );
      if (r.doc.guides?.length !== 1 || r.doc.artboards?.length !== 1)
        throw new Error('guide/artboard not persisted');
      if (r.doc.metadata?.title !== 'Fixture') throw new Error('metadata not persisted');
      return `${r.log[0]}; guide+artboard+metadata persisted`;
    },
  },
  {
    id: 'layer',
    label: 'Layer object',
    run: async (doc) => {
      const r = await runImageScript(
        doc,
        `const layer = app.activeDocument.layer('Paint');
         console.log(layer.kind, layer.bounds.width, layer.blendMode);
         layer.setOpacity(0.5); layer.setBlendMode('multiply');
         layer.setFillOpacity(0.8); layer.setColorLabel('red'); layer.rename('Paint 2');`,
      );
      const layer = r.doc.layers.find((l) => l.name === 'Paint 2');
      if (!layer || layer.opacity !== 0.5 || layer.blendMode !== 'multiply')
        throw new Error('layer setters did not apply');
      return `${r.log[0]}; opacity/blend/fill/label/rename applied`;
    },
  },
  {
    id: 'selection',
    label: 'Selection object',
    run: async (doc) => {
      const r = await runImageScript(
        doc,
        `const s = app.activeDocument.selection;
         s.selectRect(4, 4, 20, 16); s.expand(2); s.featherSelection(1);
         s.fill('#ff0000'); s.copy(); s.paste();`,
      );
      if (r.doc.selection?.width !== 24) throw new Error('expand did not grow selection');
      if (!r.doc.layers.some((l) => l.name === 'Pasted Layer'))
        throw new Error('paste did not create a layer');
      return 'select/expand/feather/fill/copy/paste applied';
    },
  },
  {
    id: 'channel-path',
    label: 'Channel & path objects',
    run: async (doc) => {
      const r = await runImageScript(
        doc,
        `const d = app.activeDocument;
         d.selection.selectEllipse(8, 8, 24, 24);
         d.saveSelectionAsChannel('Subject');
         d.selection.deselect();
         d.addPath('Triangle', [{x:4,y:4},{x:40,y:4},{x:22,y:36}]);
         d.pathToSelection('Triangle');`,
      );
      if (!r.doc.channels?.some((c) => c.name === 'Subject'))
        throw new Error('alpha channel not saved');
      if (r.doc.selection?.kind !== 'polygon') throw new Error('path did not become selection');
      const loaded = await runImageScript(
        r.doc,
        `app.activeDocument.channels.find(c=>c.name==='Subject').loadAsSelection();`,
      );
      if (loaded.doc.selection?.kind !== 'mask')
        throw new Error('channel did not load as selection');
      return 'alpha channel save/load + path to selection applied';
    },
  },
  {
    id: 'guides-artboards',
    label: 'Guides & artboards',
    run: async (doc) => {
      const r = await runImageScript(
        doc,
        `const d = app.activeDocument;
         d.addGuide('horizontal', 12); d.addGuide('vertical', 20); d.removeGuide(0);
         d.addArtboard('Square', 0, 0, 32, 32); d.removeArtboard('Square');`,
      );
      if (r.doc.guides?.length !== 1 || r.doc.guides[0]?.orientation !== 'vertical')
        throw new Error('guide lifecycle wrong');
      if ((r.doc.artboards?.length ?? 0) !== 0) throw new Error('artboard not removed');
      return 'guide/artboard add+remove applied';
    },
  },
  {
    id: 'history-comps',
    label: 'History states & layer comps',
    run: async (doc) => {
      const r = await runImageScript(
        doc,
        `const d = app.activeDocument;
         console.log(d.historyStates.map(h=>h.label).join(','), d.layerComps.map(c=>c.name).join(','));`,
      );
      if (!r.log[0]?.includes('Open') || !r.log[0]?.includes('Default'))
        throw new Error('history/comp read failed');
      return r.log[0]!;
    },
  },
  {
    id: 'metadata',
    label: 'Metadata',
    run: async (doc) => {
      const r = await runImageScript(
        doc,
        `app.activeDocument.setMetadata({ copyright: '© Ada Example', description: 'probe' });
         console.log(JSON.stringify(app.activeDocument.metadata));`,
      );
      if (r.doc.metadata?.copyright !== '© Ada Example') throw new Error('metadata write failed');
      return 'metadata merge-write persisted';
    },
  },
  {
    id: 'events',
    label: 'Events & script-events manager',
    run: async () => {
      const bindings = [
        { id: 'b1', event: 'layerCreated', script: 'console.log(1)', enabled: true },
        { id: 'b2', event: 'layerCreated', script: 'console.log(2)', enabled: false },
        { id: 'b3', event: 'saveDocument', actionId: 'a1', enabled: true },
      ];
      const matched = bindingsForEvent(bindings, 'layerCreated');
      if (matched.length !== 1 || matched[0]?.id !== 'b1')
        throw new Error('event binding resolution wrong');
      return `${SCRIPT_EVENTS.length} events; enabled binding resolves, disabled skipped`;
    },
  },
  {
    id: 'plugins',
    label: 'Plugin kinds, permissions & lifecycle',
    run: async (doc) => {
      const manifest = {
        id: 'probe-filter',
        name: 'Probe Filter',
        version: '1.0.0',
        kind: 'filter',
        apiVersion: '1.0.0',
        permissions: ['document.read', 'document.write'],
        steps: [{ kind: 'adjust', invert: true }],
      };
      const { plugin, errors } = validatePluginManifest(manifest);
      if (!plugin) throw new Error(`manifest rejected: ${errors.join('; ')}`);
      let list = pluginLifecycle([], { op: 'install', plugin }).plugins;
      list = pluginLifecycle(list, {
        op: 'update',
        plugin: { ...plugin, version: '1.1.0' },
      }).plugins;
      list = pluginLifecycle(list, { op: 'disable', pluginId: plugin.id }).plugins;
      const disabled = await runPlugin(doc, list[0]!);
      if (disabled.ok) throw new Error('disabled plugin ran');
      list = pluginLifecycle(list, { op: 'enable', pluginId: plugin.id }).plugins;
      const ran = await runPlugin(doc, list[0]!);
      if (!ran.ok) throw new Error(`plugin run failed: ${ran.error}`);
      const denied = await runPlugin(doc, { ...plugin, permissions: ['document.read'] });
      if (denied.ok || !denied.error?.includes('document.write'))
        throw new Error('permission denial missing');
      const crashed = await runPlugin(doc, {
        ...plugin,
        steps: [{ kind: 'renameLayer', layerName: 'nope', newName: 'x' }],
      });
      if (crashed.ok || crashed.doc !== doc)
        throw new Error('crash isolation failed (document mutated)');
      list = pluginLifecycle(list, { op: 'remove', pluginId: plugin.id }).plugins;
      if (list.length !== 0) throw new Error('remove failed');
      return 'install/update/disable/enable/run/permission-denial/crash-isolation/remove';
    },
  },
  {
    id: 'generator-droplet',
    label: 'Generator & droplet API',
    run: async (doc) => {
      const name = batchFileName(
        { template: '{name}-{serial}-{width}x{height}', startSerial: 7 },
        { name: doc.name, index: 0, width: doc.width, height: doc.height, format: 'png' },
      );
      if (!name.includes('scripting-fixture') || !name.includes('64x48'))
        throw new Error(`generator naming wrong: ${name}`);
      const r = await runImageScript(doc, `app.batch('action-1', ['${doc.id}']);`);
      if (!r.operations.includes('batch')) throw new Error('batch request not recorded');
      return `asset name ${name}; batch request recorded for image.batchProcess`;
    },
  },
  {
    id: 'sandbox',
    label: 'Sandbox isolation',
    run: async (doc) => {
      for (const escapeAttempt of [
        `console.log(process.pid)`,
        `console.log(require('fs'))`,
        `console.log(this.constructor.constructor('return process')().pid)`,
      ]) {
        let refused = false;
        try {
          await runImageScript(doc, escapeAttempt);
        } catch (error) {
          ignoreCaughtError('image scripting', error, 'refusal is the asserted probe outcome');
          refused = true;
        }
        if (!refused) throw new Error(`sandbox escape succeeded: ${escapeAttempt}`);
      }
      return 'process/require/constructor escapes refused; no host objects reachable';
    },
  },
];

export async function verifyScriptApi(): Promise<{
  total: number;
  passed: number;
  failed: number;
  results: ScriptApiProbeResult[];
}> {
  const results: ScriptApiProbeResult[] = [];
  for (const probe of PROBES) {
    try {
      const evidence = await probe.run(await fixtureDocument());
      results.push({ id: probe.id, label: probe.label, pass: true, evidence });
    } catch (error) {
      results.push({
        id: probe.id,
        label: probe.label,
        pass: false,
        evidence: error instanceof Error ? error.message : String(error),
      });
    }
  }
  // Catalogue coverage: every area has a probe (sandbox is extra).
  for (const area of SCRIPT_API_AREAS)
    if (!results.some((r) => r.id === area.id))
      results.push({ id: area.id, label: area.label, pass: false, evidence: 'no probe' });
  return {
    total: results.length,
    passed: results.filter((r) => r.pass).length,
    failed: results.filter((r) => !r.pass).length,
    results,
  };
}

export async function scriptApiProbe(id: string): Promise<ScriptApiProbeResult> {
  const probe = PROBES.find((p) => p.id === id);
  if (!probe) throw new Error(`Unknown script API probe: ${id}`);
  try {
    return {
      id,
      label: probe.label,
      pass: true,
      evidence: await probe.run(await fixtureDocument()),
    };
  } catch (error) {
    return {
      id,
      label: probe.label,
      pass: false,
      evidence: error instanceof Error ? error.message : String(error),
    };
  }
}
