import { describe, expect, test } from 'bun:test';
import { codeProfileFromProfile } from '@dockflow/plugin-code/functions/code-profile/code-profile-from-profile';
import { parseCodeProfile } from '@dockflow/plugin-code/functions/code-profile/parse-code-profile';
import { profileFromCodeProfile } from '@dockflow/plugin-code/functions/code-profile/profile-from-code-profile';
import { serializeCodeProfile } from '@dockflow/plugin-code/functions/code-profile/serialize-code-profile';
import {
  detectFormat,
  formatByExtension,
} from '@dockflow/plugin-image/functions/image-access-formats';
import {
  generateImageWithProvider,
  imageAiProviderStatus,
} from '../../../packages/server/src/image-ai-provider';
import { createDocument, openPsd, savePsd } from '../../../packages/server/src/image-core';
import { exportDocumentFormat } from '../../../packages/server/src/image-formats';
import { decodeImportSource } from '../../../packages/server/src/image-import';
import { mutationTestingStatus } from '../../scripts/mutation-testing-status';

describe('VS Code profiles import/export (row 63)', () => {
  test('Dockflow profile exports native slots + dockflow layers and re-imports', () => {
    const profile = {
      manifest: { id: 'mine', label: 'Mine', stack: ['layout', 'keybindings'] },
      layers: {
        layout: { kind: 'layout', label: 'Layout', settings: { 'appearance.sidebarWidth': 300 } },
        keybindings: {
          kind: 'keybindings',
          label: 'Keys',
          settings: { 'keybindings.overrides': { 'workbench.action.showCommands': 'mod+shift+p' } },
        },
      },
    };
    const exported = codeProfileFromProfile(profile, { 'editor.fontSize': 14 });
    expect(exported.name).toBe('Mine');
    expect(JSON.parse(exported.settings ?? '{}')).toEqual({ 'editor.fontSize': 14 });
    expect(JSON.parse(exported.keybindings ?? '[]')).toEqual([
      { key: 'ctrl+shift+p', command: 'workbench.action.showCommands' },
    ]);
    const parsed = parseCodeProfile(serializeCodeProfile(exported));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const imported = profileFromCodeProfile(parsed.profile);
    expect(imported.profile.manifest).toMatchObject({ id: 'mine', label: 'Mine' });
    expect(imported.profile.layers.layout?.settings).toEqual({ 'appearance.sidebarWidth': 300 });
    expect(imported.settings).toEqual({ 'editor.fontSize': 14 });
  });

  test('plain VS Code profile imports keybindings + settings, preserves other slots', () => {
    const parsed = parseCodeProfile(
      JSON.stringify({
        name: 'Web Dev',
        settings: '{ "editor.fontSize": 15 }',
        keybindings:
          '[{ "key": "ctrl+b", "command": "-workbench.action.toggleSidebarVisibility" }, { "key": "ctrl+alt+m", "command": "dockflow.music.togglePlayback", "when": "editorFocus" }]',
        extensions: [{ identifier: { id: 'dbaeumer.vscode-eslint' } }],
        futureSlot: { a: 1 },
      }),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const imported = profileFromCodeProfile(parsed.profile);
    expect(imported.profile.manifest.id).toBe('web-dev');
    expect(imported.settings).toEqual({ 'editor.fontSize': 15 });
    const overrides = imported.profile.layers.keybindings?.settings[
      'keybindings.overrides'
    ] as Record<string, string>;
    expect(overrides['workbench.action.toggleSidebarVisibility']).toBe('');
    expect(overrides['dockflow.music.togglePlayback']).toContain('alt+m');
    expect(imported.notes.join(' ')).toContain('extensions preserved');
    // Preserved slots re-export verbatim.
    const reexported = codeProfileFromProfile(imported.profile, imported.settings);
    expect(reexported.extensions).toEqual([{ identifier: { id: 'dbaeumer.vscode-eslint' } }]);
    expect(reexported.extra.futureSlot).toEqual({ a: 1 });
  });
});

describe('PSB decoder (row 65)', () => {
  test('PSB writes, detects, opens with layers, imports and exports', async () => {
    const doc = await createDocument('psb-test', 16, 12);
    const psb = await savePsd(doc, { psb: true });
    expect(psb.subarray(0, 4).toString('latin1')).toBe('8BPS');
    expect(psb[5]).toBe(2);
    expect(detectFormat(new Uint8Array(psb))).toBe('psb');
    expect(formatByExtension('psb')?.read).toBe('partial');
    const opened = await openPsd('roundtrip.psb', psb);
    expect(opened.width).toBe(16);
    expect(opened.height).toBe(12);
    expect(opened.layers.length).toBeGreaterThan(0);
    const decoded = await decodeImportSource('roundtrip.psb', psb);
    expect(decoded.format).toBe('psb');
    expect(decoded.width).toBe(16);
    const exported = await exportDocumentFormat(doc, 'psb');
    expect(exported.name.endsWith('.psb')).toBe(true);
    expect(Buffer.from(exported.dataBase64, 'base64')[5]).toBe(2);
  });
});

describe('image AI provider wiring (row 67)', () => {
  test('unconfigured status is honest local baseline, generate fails closed', async () => {
    const status = imageAiProviderStatus({});
    expect(status).toMatchObject({ provider: 'local', configured: false });
    expect(status.detail).toContain('DOCKFLOW_IMAGE_AI_BASE_URL');
    await expect(generateImageWithProvider('a cat', {})).rejects.toThrow(
      'No hosted/local image AI provider configured',
    );
  });

  test('local provider generates through the OpenAI-compatible endpoint', async () => {
    const env = {
      DOCKFLOW_IMAGE_AI_BASE_URL: 'http://127.0.0.1:11434/v1',
      DOCKFLOW_IMAGE_AI_MODEL: 'local-image-model',
    };
    expect(imageAiProviderStatus(env)).toMatchObject({
      provider: 'openai-compatible',
      configured: true,
      model: 'local-image-model',
    });
    const calls: string[] = [];
    const fakeFetch = async (url: string, options?: { headers?: [string, string][] }) => {
      calls.push(url);
      expect(options?.headers).toContainEqual(['content-type', 'application/json']);
      return {
        status: 200,
        statusText: 'OK',
        headers: [] as [string, string][],
        body: new TextEncoder().encode(
          JSON.stringify({ data: [{ b64_json: Buffer.from('png-bytes').toString('base64') }] }),
        ),
        finalUrl: url,
      };
    };
    const generated = await generateImageWithProvider('a cat', env, fakeFetch as never);
    expect(calls).toEqual(['http://127.0.0.1:11434/v1/images/generations']);
    expect(generated.png.toString()).toBe('png-bytes');
    expect(generated.model).toBe('local-image-model');
  });

  test('non-https remote provider is refused in status', () => {
    const status = imageAiProviderStatus({
      DOCKFLOW_IMAGE_AI_BASE_URL: 'http://example.com/v1',
      DOCKFLOW_IMAGE_AI_MODEL: 'm',
    });
    expect(status.configured).toBe(false);
    expect(status.detail).toContain('https');
  });
});

describe('Stryker mutation testing adapter (ADR-0038)', () => {
  test('absent dep reports the missing package with ready config, no fake score', () => {
    const status = mutationTestingStatus({ devDependencies: {} });
    expect(status.installed).toBe(false);
    expect(status.detail).toContain('@stryker-mutator/core is missing');
    expect(status.config.mutate).toContain('packages/client/src/lib/cad/solve-sketch.ts');
  });

  test('installed dep reports ready to run', () => {
    const status = mutationTestingStatus({
      devDependencies: { '@stryker-mutator/core': '^9.0.0' },
    });
    expect(status.installed).toBe(true);
  });
});
