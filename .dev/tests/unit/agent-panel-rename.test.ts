import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

/**
 * Row 193 (2026-12-28): agent editor/tab renamed to Agent.
 * User-visible labels say Agent; persisted ids (`agent` panel id,
 * conversation kind, theme var ids) stay stable so layouts, saved
 * state and profiles keep working.
 */
const read = (path: string) => readFileSync(path, 'utf8');

describe('agent panel rename', () => {
  test('i18n panel title is Agent in every locale', () => {
    for (const lang of ['en', 'cs', 'sk']) {
      expect(read(`packages/client/src/i18n/${lang}/part-08b.ts`)).toContain("agent: 'Agent',");
    }
  });

  test('MCP panel catalogue titles it Agent, id unchanged', () => {
    expect(read('packages/server/src/mcp/panel-catalogue.ts')).toContain(
      "{ id: 'agent', title: 'Agent' }",
    );
  });

  test('panel registry keeps persisted id and title key', () => {
    const registry = read('packages/client/src/lib/layout/panel-registry.ts');
    expect(registry).toContain("id: 'agent',");
    expect(registry).toContain("titleKey: 'agent',");
    expect(registry).toContain("'Loading agent…'");
  });
});
