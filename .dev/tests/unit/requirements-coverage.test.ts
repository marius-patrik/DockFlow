import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { PANEL_IDS } from '../../../packages/client/src/lib/layout/panel-ids';

const root = path.resolve(import.meta.dir, '../../..');

describe('implemented-surface requirements', () => {
  test('every registered panel has an indexed requirements file', () => {
    const index = readFileSync(path.join(root, '.agents/notes/requirements/README.md'), 'utf8');
    const indexed = new Set([...index.matchAll(/\(([\w-]+)\.md\)/g)].map((m) => m[1]));
    const missing = PANEL_IDS.filter(
      (panelId) =>
        !indexed.has(panelId) ||
        !existsSync(path.join(root, '.agents/notes/requirements', `${panelId}.md`)),
    );
    expect(missing).toEqual([]);
  });

  test('system requirements are indexed and present', () => {
    const index = readFileSync(path.join(root, '.agents/notes/requirements/README.md'), 'utf8');
    const indexed = new Set([...index.matchAll(/\(([\w-]+)\.md\)/g)].map((m) => m[1]));
    const missing: string[] = [];
    for (const name of [
      'editor',
      'shell',
      'settings-theme',
      'auth',
      'data-server-api',
      'security',
      'i18n-help',
      'native-updates',
      'quality-ci',
    ]) {
      if (
        !indexed.has(name) ||
        !existsSync(path.join(root, '.agents/notes/requirements', `${name}.md`))
      )
        missing.push(name);
    }
    expect(missing).toEqual([]);
  });

  test('decisions and requirements indexes resolve', () => {
    expect(existsSync(path.join(root, '.agents/notes/decisions/README.md'))).toBe(true);
    expect(existsSync(path.join(root, '.agents/notes/requirements/README.md'))).toBe(true);
  });
});
