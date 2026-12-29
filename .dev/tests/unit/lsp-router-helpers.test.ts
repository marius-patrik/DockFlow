import { describe, expect, test } from 'bun:test';
import { lspRouter } from '../../../packages/server/src/lsp/router';
import { compactLocation } from '../../../packages/server/src/lsp/router/compact-location';
import { compactLocations } from '../../../packages/server/src/lsp/router/compact-locations';
import { compactSymbols } from '../../../packages/server/src/lsp/router/compact-symbols';
import { positionInput, rangeInput } from '../../../packages/server/src/lsp/router/router-inputs';

describe('lsp router helpers', () => {
  test('router procedure names and order are unchanged', () => {
    expect(Object.keys(lspRouter._def.procedures)).toEqual([
      'servers',
      'install',
      'restart',
      'stop',
      'diagnostics',
      'hover',
      'definition',
      'typeDefinition',
      'implementation',
      'references',
      'symbols',
      'workspaceSymbols',
      'completion',
      'prepareRename',
      'rename',
      'codeActions',
      'applyCodeAction',
      'format',
    ]);
  });

  test('compactLocation prefers target uri/selection range and relativises', () => {
    const range = { start: { line: 1, character: 2 }, end: { line: 1, character: 5 } };
    expect(
      compactLocation('/ws', {
        uri: 'file:///ws/old.ts',
        targetUri: 'file:///ws/packages/client/src/a.ts',
        range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } },
        targetSelectionRange: range,
      }),
    ).toEqual({ path: 'packages/client/src/a.ts', range });
    expect(compactLocation('/ws', {})).toEqual({ path: '', range: null });
  });

  test('compactLocations wraps singles, caps and totals', () => {
    expect(compactLocations('/ws', null)).toEqual({ total: 0, locations: [] });
    const single = compactLocations('/ws', { uri: 'file:///ws/a.ts' }) as {
      total: number;
      locations: unknown[];
    };
    expect(single.total).toBe(1);
    expect(single.locations).toHaveLength(1);
    const many = compactLocations(
      '/ws',
      Array.from({ length: 150 }, () => ({ uri: 'file:///ws/a.ts' })),
    ) as { total: number; locations: unknown[] };
    expect(many.total).toBe(150);
    expect(many.locations).toHaveLength(100);
  });

  test('compactSymbols walks children and location paths', () => {
    const result = compactSymbols('/ws', [
      {
        name: 'Outer',
        kind: 5,
        location: {
          uri: 'file:///ws/a.ts',
          range: { start: { line: 0, character: 0 }, end: { line: 9, character: 0 } },
        },
        children: [{ name: 'inner', kind: 6, containerName: 'Outer' }],
      },
    ]) as { total: number; symbols: Record<string, unknown>[] };
    expect(result.total).toBe(1);
    expect(result.symbols[0]?.name).toBe('Outer');
    expect((result.symbols[0]?.path as { path: string } | undefined)?.path).toBe('a.ts');
    expect(
      (result.symbols[0]?.children as Record<string, unknown>[] | undefined)?.[0]?.detail,
    ).toBe('Outer');
    expect(compactSymbols('/ws', 'junk')).toEqual({ total: 0, symbols: [] });
  });

  test('inputs keep their bounds', () => {
    expect(positionInput.safeParse({ path: 'a.ts', line: 0, character: 0 }).success).toBe(true);
    expect(positionInput.safeParse({ path: '', line: 0, character: 0 }).success).toBe(false);
    expect(positionInput.safeParse({ path: 'a.ts', line: -1, character: 0 }).success).toBe(false);
    expect(
      rangeInput.safeParse({
        start: { line: 0, character: 0 },
        end: { line: 1, character: 0 },
      }).success,
    ).toBe(true);
    expect(
      rangeInput.safeParse({
        start: { line: -1, character: 0 },
        end: { line: 1, character: 0 },
      }).success,
    ).toBe(false);
  });
});
