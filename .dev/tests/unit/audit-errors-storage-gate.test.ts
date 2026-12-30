import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import {
  classifyMirrorKey,
  MIRROR_DYNAMIC_PREFIXES,
  MIRROR_REGISTRY,
} from '../../../packages/lib/src/account-mirror/mirror-registry';
import { EXCLUDED_SCOPES, GATED_SCOPES } from '../../scripts/silent-catch';
import { scanTree } from '../../scripts/silent-catch-scan-tree';

/**
 * PLAN rows 5+6 (issue #577): silent-catch / fire-and-forget gate
 * coverage and localStorage account-scoping classification.
 *
 * Row 5: the silent-catch gate covers every shipped source tree
 * (packages, plugins, apps) at zero findings, with exactly the
 * pinned vendored/migration exclusions — the exclusion set cannot
 * grow silently. `.dev/` tooling is unshipped and measured, not
 * gated.
 *
 * Row 6: every persisted base key (literal scoped-mirror argument
 * or const-defined KEY/STORAGE constant) is classified in the
 * mirror registry, dynamic template keys are classified by prefix,
 * and no raw web-storage call exists in the plugin trees, the app
 * shell or the server outside the audited mechanism (the
 * client/lib/diagram per-call audit lives in
 * localstorage-account-scope-gate.test.ts). Keys classified
 * account-scoped-local have no Postgres mirror recorded — that
 * count is the named row-6 remainder, pinned here so it can only
 * shrink deliberately.
 */
const ROOT = join(import.meta.dir, '../../..');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return entry.name === 'node_modules' ? [] : sourceFiles(path);
    }
    return /\.(ts|tsx)$/.test(entry.name) ? [path] : [];
  });
}

function readTree(rel: string): Map<string, string> {
  const dir = join(ROOT, rel);
  return new Map(
    sourceFiles(dir).map((file) => [relative(ROOT, file), readFileSync(file, 'utf8')]),
  );
}

const KEY_PREFIX = /^(dockflow|kicad\.|blender\.|illustrator\.|cad-)/;

describe('row 5: silent-catch gate coverage', () => {
  test('gated scopes are exactly the shipped source trees', () => {
    expect(GATED_SCOPES).toEqual([
      'packages/client/src/',
      'packages/lib/src/',
      'packages/server/src/',
      'plugins/',
      'apps/',
    ]);
    expect(EXCLUDED_SCOPES).toEqual([
      'components/hairline/',
      'components/react-bits/',
      'src/db/migrations/',
      'node_modules/',
    ]);
  });

  test('app shell tree is at zero silent-catch findings', () => {
    expect(scanTree(['apps/'])).toEqual([]);
  });
});

describe('row 6: localStorage account-scoping classification', () => {
  const contents = new Map<string, string>([
    ...readTree('packages/client/src'),
    ...readTree('packages/lib/src'),
    ...readTree('plugins'),
  ]);

  test('every literal and const-defined persisted key is classified', () => {
    const unclassified: string[] = [];
    for (const [file, content] of contents) {
      for (const match of content.matchAll(/\b(?:read|write|remove)ScopedMirror\(\s*'([^']+)'/g)) {
        const key = match[1]!;
        if (classifyMirrorKey(key) === undefined) unclassified.push(`${file}: ${key}`);
      }
      for (const match of content.matchAll(/\bconst [A-Z_]*(?:KEY|STORAGE)[A-Z_]* = '([^']+)'/g)) {
        const key = match[1]!;
        if (!KEY_PREFIX.test(key)) continue;
        if (classifyMirrorKey(key) === undefined) unclassified.push(`${file}: ${key}`);
      }
      for (const match of content.matchAll(
        /\b(?:read|write|remove)ScopedMirror\(\s*`([^`$]+)\$\{/g,
      )) {
        const prefix = match[1]!;
        if (!(prefix in MIRROR_DYNAMIC_PREFIXES)) {
          unclassified.push(`${file}: dynamic ${prefix}`);
        }
      }
    }
    expect(unclassified).toEqual([]);
  });

  test('postgres, device, session and sensitive sets are exact', () => {
    const byCategory = (category: string) =>
      Object.entries(MIRROR_REGISTRY)
        .filter(([, value]) => value === category)
        .map(([key]) => key)
        .sort();
    expect(byCategory('postgres')).toEqual(['dockflow-clipboard-history', 'dockflow-settings']);
    expect(byCategory('device')).toEqual([
      'dockflow-install-seed',
      'dockflow-language-packs',
      'dockflow-update-rollback',
      'dockflow.known-host-keys.v1',
      'dockflow.music.deviceId',
      'dockflow.music.deviceName',
      'dockflow.remote-servers.v1',
    ]);
    expect(byCategory('session')).toEqual([
      'dockflow-browser-session',
      'dockflow.pending-invite',
      'dockflow.pendingDeepLinks',
      'dockflow.pendingPaletteQuery',
      'dockflow.pendingSettingsField',
      'dockflow.pendingSettingsTab',
    ]);
    expect(byCategory('sensitive-local')).toEqual([
      'dockflow-browser-cookies',
      'dockflow-browser-site-permissions',
      'dockflow-db-connection',
      'dockflow-keychain',
      'dockflow-keychain-host',
      'dockflow-keychain:vault-key:v1',
    ]);
    // Named remainder: account-scoped keys with no Postgres mirror
    // recorded. Pinning the count makes growth a deliberate,
    // reviewed change and shrinkage visible.
    expect(byCategory('account-scoped-local')).toHaveLength(150);
    expect(Object.keys(MIRROR_REGISTRY)).toHaveLength(171);
  });

  test('classifyMirrorKey resolves exact, dynamic and unknown keys', () => {
    expect(classifyMirrorKey('dockflow-settings')).toBe('postgres');
    expect(classifyMirrorKey('dockflow-db-connection')).toBe('sensitive-local');
    expect(classifyMirrorKey('dockflow-kicad-prefs-alice')).toBe('account-scoped-local');
    expect(classifyMirrorKey('dockflow-never-registered')).toBeUndefined();
  });

  test('no raw web-storage calls in plugins, app shell or server', () => {
    const offenders: string[] = [];
    for (const rel of ['plugins/document', 'plugins/layout', 'plugins/sheet', 'apps']) {
      for (const [file, content] of readTree(rel)) {
        for (const match of content.matchAll(
          /\b(?:window\.)?(?:localStorage|sessionStorage)\??\.(?:getItem|setItem|removeItem|clear)\(/g,
        )) {
          offenders.push(`${file}: ${match[0]}`);
        }
      }
    }
    for (const [file, content] of readTree('packages/server/src')) {
      if (file.includes('/db/migrations/')) continue;
      for (const match of content.matchAll(
        /\b(?:window\.)?(?:localStorage|sessionStorage)\??\.(?:getItem|setItem|removeItem|clear)\(/g,
      )) {
        offenders.push(`${file}: ${match[0]}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
