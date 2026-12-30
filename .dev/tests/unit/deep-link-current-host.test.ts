import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { buildDockflowLink } from '@/lib/deep-links/build-dockflow-link';
import { buildHttpsDockflowLink } from '@/lib/deep-links/build-https-dockflow-link';
import { executeDeepLink } from '@/lib/deep-links/execute-deep-link';
import { parseDockflowLink } from '@/lib/deep-links/parse-dockflow-link';
import { tsStructure } from '../../scripts/ts-structure';

const ROOT = path.join(import.meta.dir, '..', '..', '..');
const CURRENT = 'https://desktop.example:8443';

describe('deep links resolve against the current host only (PLAN row 26)', () => {
  test('canonical spellings parse positively on the current host', () => {
    expect(
      parseDockflowLink(buildDockflowLink('ui.openPanel', { panelId: 'settings' }), CURRENT),
    ).toEqual({ path: 'ui.openPanel', input: { panelId: 'settings' }, form: 'scheme' });
    expect(parseDockflowLink('dockflow:///action/settings.get', CURRENT)).toEqual({
      path: 'settings.get',
      input: {},
      form: 'scheme',
    });
    const https = buildHttpsDockflowLink(CURRENT, 'ui.openPanel', { panelId: 'files' });
    expect(parseDockflowLink(https, CURRENT)).toEqual({
      path: 'ui.openPanel',
      input: { panelId: 'files' },
      form: 'https',
    });
    expect(parseDockflowLink('/link/ui.openSettingsTab?tab=profiles', CURRENT).form).toBe('in-app');
  });

  test('a host inside a scheme link refuses by name, never reinterpreted', () => {
    for (const raw of [
      'dockflow://evil.example/action/ui.openPanel?panelId=settings',
      'dockflow://ui.openPanel?panelId=settings',
      'web+dockflow://evil.example/ui.openPanel',
    ]) {
      expect(() => parseDockflowLink(raw, CURRENT)).toThrow('must not name one');
    }
    expect(() => parseDockflowLink('dockflow://user:pass@action/ui.openPanel', CURRENT)).toThrow(
      'credentials',
    );
    expect(() => parseDockflowLink('dockflow://action:8443/ui.openPanel', CURRENT)).toThrow(
      'host or port',
    );
  });

  test('an HTTPS link for another host refuses against the current host', () => {
    expect(() =>
      parseDockflowLink('https://evil.example/link/ui.openPanel?panelId=settings', CURRENT),
    ).toThrow('not the current host');
    expect(() => parseDockflowLink('//evil.example/link/ui.openPanel', CURRENT)).toThrow(
      'not the current host',
    );
    expect(() => parseDockflowLink('https://desktop.example/link/ui.openPanel', CURRENT)).toThrow(
      'not the current host',
    );
    expect(() =>
      parseDockflowLink('https://user@desktop.example:8443/link/ui.openPanel', CURRENT),
    ).toThrow('credentials');
  });

  test('unknown and malformed forms fail closed with a readable reason', () => {
    for (const raw of [
      'ftp://desktop.example:8443/link/ui.openPanel',
      'file:///link/ui.openPanel',
      'javascript:alert(1)',
      'dockflow://action/ui.openPanel/extra',
      'dockflow://action/ui.openPanel#panelId=settings',
      'dockflow://action/%E0%A4%A',
      'dockflow://action/ui.openPanel?panelId=a&panelId=b',
      'dockflow://action/ui.openPanel?__proto__=polluted',
      'dockflow://action/settings.get?input=eyJfX3Byb3RvX18iOnt9fQ',
      'dockflow://action/settings.get?input=not-json!!',
      ' dockflow://action/ui.openPanel',
    ]) {
      expect(() => parseDockflowLink(raw, CURRENT)).toThrow();
    }
  });

  test('executor binds parsing to the active host and refuses unknown UI intents', async () => {
    const host = tsStructure(
      readFileSync(path.join(ROOT, 'packages/client/src/components/DeepLinkHost.tsx'), 'utf8'),
    );
    // Parsing is bound to the active server origin, falling back to
    // the serving origin — never to a host named inside the link.
    expect(host.callArgs).toContain(
      'parseDockflowLink(raw, getActiveRemoteServer()?.origin ?? window.location.origin)',
    );
    expect(host.calls).toContain("link.path.startsWith('ui.')");
    expect(host.templates).toContain('Unknown panel "${}"');
    const executor = tsStructure(
      readFileSync(
        path.join(ROOT, 'packages/client/src/lib/deep-links/execute-deep-link.ts'),
        'utf8',
      ),
    );
    expect(executor.comparisons.filter((entry) => entry.startsWith('path ==='))).toEqual([
      "path === 'ui.openPanel'",
      "path === 'ui.openSettingsField'",
      "path === 'ui.openSettingsTab'",
      "path === 'ui.runCommand'",
      "path === 'ui.runToolbarAction'",
    ]);
    // Behaviour: the settings-field intent records the field request
    // before opening Settings; an unknown ui.* intent refuses by name.
    const routed: string[] = [];
    await executeDeepLink(
      'ui.openSettingsField',
      { fieldKey: 'general.language', sectionId: 'general' },
      {
        openPanel: (panelId) => routed.push(`panel:${panelId}`),
        requestSettingsTab: (tab) => routed.push(`tab:${tab}`),
        requestSettingsField: (request) =>
          routed.push(`field:${request.sectionId ?? ''}:${request.fieldKey}`),
        runCommand: () => true,
        runToolbarAction: () => true,
        trpc: {},
      },
    );
    expect(routed).toEqual(['field:general:general.language', 'panel:settings']);
    await expect(
      executeDeepLink(
        'ui.bogusIntent',
        {},
        {
          openPanel: () => {},
          requestSettingsTab: () => {},
          requestSettingsField: () => {},
          runCommand: () => true,
          runToolbarAction: () => true,
          trpc: {},
        },
      ),
    ).rejects.toThrow('Unknown action "ui.bogusIntent"');
    const native = readFileSync(path.join(ROOT, 'apps/native/src/lib.rs'), 'utf8');
    const rustFunctions = Array.from(native.matchAll(/\bfn\s+(\w+)\s*\(/g), (match) => match[1]);
    expect(rustFunctions).toContain('is_canonical_deep_link');
    expect(rustFunctions).toContain('host_in_link_and_unknown_forms_drop');
  });
});
