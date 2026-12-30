import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { tsStructure } from '../../scripts/ts-structure';

/**
 * Row 193 (2026-12-28): agent editor/tab renamed to Agent.
 * User-visible labels say Agent; persisted ids (`agent` panel id,
 * conversation kind, theme var ids) stay stable so layouts, saved
 * state and profiles keep working.
 */
const structure = (path: string) => tsStructure(readFileSync(path, 'utf8'));

describe('agent panel rename', () => {
  test('i18n panel title is Agent in every locale', () => {
    for (const lang of ['en', 'cs', 'sk']) {
      expect(
        structure(`packages/client/src/i18n/${lang}/part-08b.ts`).stringProperties.agent,
      ).toEqual(['Agent']);
    }
  });

  test('MCP panel catalogue titles it Agent, id unchanged', () => {
    const catalogue = structure('packages/server/src/mcp/panel-catalogue.ts');
    expect(catalogue.stringProperties.id).toContain('agent');
    expect(catalogue.stringProperties.title).toContain('Agent');
  });

  test('panel registry keeps persisted id and title key', () => {
    const registry = structure('packages/client/src/lib/layout/panel-registry.ts');
    expect(registry.stringProperties.id).toContain('agent');
    expect(registry.stringProperties.titleKey).toContain('agent');
    expect(registry.stringLiterals).toContain('Loading agent…');
  });
});
