import { describe, expect, test } from 'bun:test';
import { tsStructure } from '../../scripts/ts-structure';

describe('tsStructure (PLAN 34 parsed wiring)', () => {
  test('imports carry specifier and binding names, aliases resolve to the imported name', () => {
    const structure = tsStructure(
      [
        "import { readFileSync } from 'node:fs';",
        "import Default, { a as b, type C } from './mod';",
        "import * as ns from './ns';",
        "import './side-effect';",
        "export { thing } from './re-export';",
      ].join('\n'),
    );
    expect(structure.imports).toEqual([
      './mod:C',
      './mod:a',
      './mod:default',
      './ns:*',
      './re-export:thing',
      './side-effect',
      'node:fs:readFileSync',
    ]);
  });

  test('calls carry callee chains and first string argument; comments and strings do not count', () => {
    const structure = tsStructure(
      [
        "// recordVersion('comment')",
        'const label = "recordVersion(\'string\')";',
        "recordVersion('document', id, label, state);",
        'client.backup.exportWorkspace.query();',
        'const re = /a\\/b/;',
        'value.replace(re, `x${format(name)}`);',
      ].join('\n'),
    );
    expect(structure.calls).toEqual([
      'client.backup.exportWorkspace.query',
      'format',
      "recordVersion('document')",
      'value.replace',
    ]);
    expect(structure.stringLiterals).toEqual(['document', "recordVersion('string')"]);
  });

  test('JSX tags and string arrays survive attribute expressions and comparisons', () => {
    const structure = tsStructure(
      [
        'const masked = [',
        "  'transport.js',",
        "  '/scramjet/inject.js',",
        '];',
        'const el = (',
        '  <Panel onDelete={remove} count={items.length}>',
        '    {count < Limit ? <VersionHistoryDialog surface="diagram" /> : null}',
        '  </Panel>',
        ');',
      ].join('\n'),
    );
    expect(structure.jsxTags).toEqual(['Panel', 'VersionHistoryDialog']);
    expect(structure.stringArrays).toEqual([['transport.js', '/scramjet/inject.js']]);
    expect(structure.stringLiterals).toEqual(['/scramjet/inject.js', 'diagram', 'transport.js']);
  });

  test('identifiers, chains, dep arrays, comparisons, usages, properties, templates', () => {
    const structure = tsStructure(
      [
        'const STABLE_OPEN_MS = 5000;',
        'useEffect(run, [signedIn, queryClient, endpointEpoch]);',
        'if (JSON.stringify(next) !== JSON.stringify(config)) rebuild();',
        "if (event.request.destination !== 'document') plain();",
        'const headers = {',
        "  'x-dockflow-frame': '1',",
        '};',
        'const note = `proxy error: $' + '{message}`;',
        'const el = <PanelErrorBoundary compact label="Dock" />;',
        'const frame = <iframe name={browserFrameName(tabId)} />;',
        'excludeRef.current.add(id);',
      ].join('\n'),
    );
    expect(structure.identifiers).toContain('STABLE_OPEN_MS');
    expect(structure.memberChains).toContain('excludeRef.current.add');
    expect(structure.identifierArrays).toContainEqual(['signedIn', 'queryClient', 'endpointEpoch']);
    expect(structure.comparisons).toEqual([
      'JSON.stringify(next) !== JSON.stringify(config)',
      "event.request.destination !== 'document'",
    ]);
    expect(structure.jsxUsages).toEqual([
      'PanelErrorBoundary compact label="Dock"',
      'iframe name={browserFrameName(tabId)}',
    ]);
    expect(structure.stringProperties).toEqual({ 'x-dockflow-frame': ['1'] });
    expect(structure.templates).toEqual(['proxy error: $' + '{}']);
    expect(structure.callArgs).toContain('browserFrameName(tabId)');
    expect(structure.callArgs).toContain('JSON.stringify(next)');
  });
});
