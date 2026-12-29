import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { PANEL_IDS } from '../../../src/lib/layout/panel-ids';

const root = path.resolve(import.meta.dir, '../../..');

describe('implemented-surface contracts', () => {
  test('every registered panel has an indexed contract file', () => {
    const index = readFileSync(path.join(root, '.agents/contracts/README.md'), 'utf8');
    for (const panelId of PANEL_IDS) {
      expect(index).toContain(`(${panelId}.md)`);
      expect(existsSync(path.join(root, '.agents/contracts', `${panelId}.md`))).toBe(true);
    }
  });

  test('system contracts are indexed and present', () => {
    const index = readFileSync(path.join(root, '.agents/contracts/README.md'), 'utf8');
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
      expect(existsSync(path.join(root, '.agents/contracts', `${name}.md`))).toBe(true);
    }
  });

  test('decisions and requirements indexes resolve', () => {
    expect(existsSync(path.join(root, '.agents/decisions/README.md'))).toBe(true);
    expect(existsSync(path.join(root, '.agents/requirements/README.md'))).toBe(true);
  });
});
