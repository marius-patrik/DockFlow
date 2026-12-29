import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { PANEL_IDS } from '../../../packages/client/src/lib/layout/panel-ids';

const root = path.resolve(import.meta.dir, '../../..');

describe('implemented-surface requirements', () => {
  test('every registered panel has an indexed requirements file', () => {
    const index = readFileSync(path.join(root, '.agents/notes/requirements/README.md'), 'utf8');
    for (const panelId of PANEL_IDS) {
      expect(index).toContain(`(${panelId}.md)`);
      expect(existsSync(path.join(root, '.agents/notes/requirements', `${panelId}.md`))).toBe(true);
    }
  });

  test('system requirements are indexed and present', () => {
    const index = readFileSync(path.join(root, '.agents/notes/requirements/README.md'), 'utf8');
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
      expect(index).toContain(`(${name}.md)`);
      expect(existsSync(path.join(root, '.agents/notes/requirements', `${name}.md`))).toBe(true);
    }
  });

  test('decisions and requirements indexes resolve', () => {
    expect(existsSync(path.join(root, '.agents/notes/decisions/README.md'))).toBe(true);
    expect(existsSync(path.join(root, '.agents/notes/requirements/README.md'))).toBe(true);
  });
});
