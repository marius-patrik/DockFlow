import { describe, expect, test } from 'bun:test';
import type { CodeDiagnosticFile } from '@dockflow/plugin-code/functions/code-diagnostics-types';
import { filterProblemFiles } from '@dockflow/plugin-code/functions/filter-problem-files';

const files: CodeDiagnosticFile[] = [
  {
    path: 'src/app.ts',
    diagnostics: [
      {
        range: { start: { line: 0, character: 0 } },
        severity: 1,
        message: 'Type mismatch',
      },
      {
        range: { start: { line: 4, character: 2 } },
        severity: 2,
        message: 'Unused variable',
      },
      {
        range: { start: { line: 8, character: 0 } },
        severity: 3,
        message: 'Consider extracting',
      },
    ],
  },
  {
    path: 'src/util.ts',
    diagnostics: [
      {
        range: { start: { line: 1, character: 0 } },
        severity: 2,
        message: 'Type assertion is redundant',
      },
    ],
  },
];

describe('filterProblemFiles (Problems panel, @dockflow/plugin-code)', () => {
  test('all keeps every severity and file', () => {
    expect(filterProblemFiles(files, 'all', '')).toEqual(files);
  });

  test('error keeps only errors, dropping emptied files', () => {
    const result = filterProblemFiles(files, 'error', '');
    expect(result.map((file) => file.path)).toEqual(['src/app.ts']);
    expect(result[0]?.diagnostics.map((item) => item.message)).toEqual(['Type mismatch']);
  });

  test('warning keeps errors and warnings', () => {
    const result = filterProblemFiles(files, 'warning', '');
    expect(result.map((file) => file.diagnostics.length)).toEqual([2, 1]);
  });

  test('search matches message and path case-insensitively', () => {
    expect(
      filterProblemFiles(files, 'all', 'TYPE').flatMap((file) =>
        file.diagnostics.map((item) => item.message),
      ),
    ).toEqual(['Type mismatch', 'Type assertion is redundant']);
    expect(filterProblemFiles(files, 'all', 'util').map((file) => file.path)).toEqual([
      'src/util.ts',
    ]);
  });
});
