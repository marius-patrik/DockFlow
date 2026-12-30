import { describe, expect, test } from 'bun:test';
import {
  applyDiagnosticOperations,
  type DiagnosticIssueCode,
  normalizeDiagnostic,
  normalizeDiagnosticUri,
  parseDiagnosticCollections,
  planExtensionDiagnostics,
  problemsModel,
} from '@/lib/vscode-extension-diagnostics';

const range = { startLine: 0, startCharacter: 1, endLine: 0, endCharacter: 5 };

describe('diagnostic normalisation', () => {
  test('defaults severity to error and normalises every optional field', () => {
    const { diagnostic, issues } = normalizeDiagnostic({
      range,
      message: '  unused variable  ',
      source: ' ts ',
      code: { value: 6133, target: 'HTTPS://example.com/ts6133' },
      tags: [2, 'unnecessary', 2],
      relatedInformation: [{ uri: 'FILE:///a.ts', range, message: 'declared here' }],
    });
    expect(issues).toEqual([]);
    expect(diagnostic).toEqual({
      range,
      message: 'unused variable',
      severity: 'error',
      source: 'ts',
      code: 6133,
      codeTarget: 'https://example.com/ts6133',
      tags: ['deprecated', 'unnecessary'],
      relatedInformation: [{ uri: 'file:///a.ts', range, message: 'declared here' }],
    });
  });

  test('numeric severities map to VS Code values', () => {
    for (const [value, name] of [
      [0, 'error'],
      [1, 'warning'],
      [2, 'information'],
      [3, 'hint'],
    ] as const) {
      expect(
        normalizeDiagnostic({ range, message: 'm', severity: value }).diagnostic?.severity,
      ).toBe(name);
    }
  });

  test('core-field failures refuse the diagnostic by name', () => {
    const cases: [unknown, DiagnosticIssueCode][] = [
      ['junk', 'invalid-diagnostic'],
      [{ range: { ...range, endCharacter: 0 }, message: 'm' }, 'invalid-range'],
      [{ range: { ...range, startLine: -1 }, message: 'm' }, 'invalid-range'],
      [{ range: { ...range, startLine: 1.5 }, message: 'm' }, 'invalid-range'],
      [{ range, message: '   ' }, 'invalid-message'],
      [{ range, message: 'm', severity: 'fatal' }, 'invalid-severity'],
      [{ range, message: 'm', severity: 4 }, 'invalid-severity'],
    ];
    for (const [raw, code] of cases) {
      const { diagnostic, issues } = normalizeDiagnostic(raw);
      expect(diagnostic).toBeUndefined();
      expect(issues.map((found) => found.code)).toContain(code);
    }
  });

  test('optional-field failures drop only the field', () => {
    const { diagnostic, issues } = normalizeDiagnostic({
      range,
      message: 'm',
      severity: 'warning',
      source: 42,
      code: { value: 'X1', target: 'file:///etc/passwd' },
      tags: ['unnecessary', 'bogus'],
      relatedInformation: [{ uri: 'no scheme', range, message: 'x' }],
    });
    expect(diagnostic?.severity).toBe('warning');
    expect(diagnostic?.source).toBeUndefined();
    expect(diagnostic?.code).toBe('X1');
    expect(diagnostic?.codeTarget).toBeUndefined();
    expect(diagnostic?.tags).toEqual(['unnecessary']);
    expect(diagnostic?.relatedInformation).toEqual([]);
    expect(issues.map((found) => found.code)).toEqual([
      'invalid-tag',
      'invalid-related-information',
      'invalid-source',
      'invalid-code',
    ]);
  });

  test('URIs need a scheme and no whitespace', () => {
    expect(normalizeDiagnosticUri('file:///a b.ts')).toBeUndefined();
    expect(normalizeDiagnosticUri('/a.ts')).toBeUndefined();
    expect(normalizeDiagnosticUri('untitled:Untitled-1')).toBe('untitled:Untitled-1');
  });
});

describe('collections and operations', () => {
  test('parse normalises ids, defaults the name, replaces per URI', () => {
    const { state, issues } = parseDiagnosticCollections([
      {
        extensionId: 'Pub.Ext',
        entries: [
          { uri: 'file:///b.ts', diagnostics: [{ range, message: 'old' }] },
          { uri: 'file:///a.ts', diagnostics: [{ range, message: 'keep' }] },
          { uri: 'file:///b.ts', diagnostics: [] },
        ],
      },
      { extensionId: 'pub.ext', entries: [] },
      { extensionId: 'no-dot', entries: [] },
    ]);
    expect(state.collections).toHaveLength(1);
    expect(state.collections[0]?.name).toBe('pub.ext');
    expect(state.collections[0]?.entries.map((entry) => entry.uri)).toEqual(['file:///a.ts']);
    expect(issues.map((found) => found.code)).toEqual([
      'duplicate-collection',
      'invalid-extension-id',
    ]);
  });

  test('set creates, delete and clear empty, dispose refuses later publishing', () => {
    const { state, issues } = applyDiagnosticOperations({ collections: [], disposed: [] }, [
      {
        type: 'set',
        extensionId: 'a.b',
        name: 'lint',
        uri: 'file:///a.ts',
        diagnostics: [{ range, message: 'one' }],
      },
      { type: 'delete', extensionId: 'a.b', name: 'lint', uri: 'file:///a.ts' },
      { type: 'clear', extensionId: 'a.b', name: 'missing' },
      { type: 'dispose', extensionId: 'a.b', name: 'lint' },
      {
        type: 'set',
        extensionId: 'a.b',
        name: 'lint',
        uri: 'file:///a.ts',
        diagnostics: [{ range, message: 'zombie' }],
      },
      { type: 'explode', extensionId: 'a.b' },
    ]);
    expect(state.collections).toEqual([]);
    expect(state.disposed).toEqual([{ extensionId: 'a.b', name: 'lint' }]);
    expect(issues.map((found) => found.code)).toEqual([
      'unknown-collection',
      'collection-disposed',
      'invalid-operation',
    ]);
  });

  test('operations do not mutate the input state', () => {
    const parsed = parseDiagnosticCollections([
      {
        extensionId: 'a.b',
        entries: [{ uri: 'file:///a.ts', diagnostics: [{ range, message: 'one' }] }],
      },
    ]);
    applyDiagnosticOperations(parsed.state, [{ type: 'clear', extensionId: 'a.b' }]);
    expect(parsed.state.collections[0]?.entries).toHaveLength(1);
  });
});

describe('problems model', () => {
  const plan = planExtensionDiagnostics({
    collections: [
      {
        extensionId: 'a.lint',
        entries: [
          {
            uri: 'file:///b.ts',
            diagnostics: [
              { range, message: 'hint here', severity: 'hint', source: 'lint' },
              { range, message: 'error here', severity: 'error', code: 'E1' },
            ],
          },
        ],
      },
      {
        extensionId: 'c.types',
        entries: [
          {
            uri: 'file:///b.ts',
            diagnostics: [{ range, message: 'warn here', severity: 1 }],
          },
          {
            uri: 'file:///a.ts',
            diagnostics: [{ range, message: 'info here', severity: 'information' }],
          },
        ],
      },
    ],
  });

  test('merges across collections, groups by URI, sorts by severity, counts all', () => {
    expect(plan.issues).toEqual([]);
    expect(plan.problems.total).toBe(4);
    expect(plan.problems.files).toBe(2);
    expect(plan.problems.counts).toEqual({ error: 1, warning: 1, information: 1, hint: 1 });
    expect(plan.problems.groups.map((group) => group.uri)).toEqual([
      'file:///a.ts',
      'file:///b.ts',
    ]);
    expect(plan.problems.groups[1]?.diagnostics.map((d) => d.severity)).toEqual([
      'error',
      'warning',
      'hint',
    ]);
    expect(plan.problems.groups[1]?.diagnostics[1]?.extensionId).toBe('c.types');
  });

  test('filters by severity, query and URI without changing total counts', () => {
    const bySeverity = problemsModel(plan.state, { severities: ['error', 'warning'] });
    expect(bySeverity.filteredTotal).toBe(2);
    expect(bySeverity.total).toBe(4);
    expect(problemsModel(plan.state, { query: 'e1' }).filteredTotal).toBe(1);
    expect(problemsModel(plan.state, { query: 'LINT' }).filteredTotal).toBe(1);
    expect(problemsModel(plan.state, { uri: 'FILE:///a.ts' }).groups).toHaveLength(1);
    expect(problemsModel(plan.state, { uri: 'not a uri' }).filteredTotal).toBe(0);
  });
});
