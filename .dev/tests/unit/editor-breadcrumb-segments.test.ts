import { describe, expect, test } from 'bun:test';
import { editorBreadcrumbSegments } from '../../../packages/client/src/lib/editor-breadcrumb-segments';

describe('editorBreadcrumbSegments', () => {
  test('each segment carries the path Explorer reveals for it', () => {
    expect(editorBreadcrumbSegments('src/components/EditorBreadcrumbs.tsx')).toEqual([
      { name: 'src', path: 'src', isFile: false },
      { name: 'components', path: 'src/components', isFile: false },
      {
        name: 'EditorBreadcrumbs.tsx',
        path: 'src/components/EditorBreadcrumbs.tsx',
        isFile: true,
      },
    ]);
  });

  test('a root-level file is a single file segment', () => {
    expect(editorBreadcrumbSegments('README.md')).toEqual([
      { name: 'README.md', path: 'README.md', isFile: true },
    ]);
  });

  test('leading, trailing and doubled slashes normalise away', () => {
    expect(editorBreadcrumbSegments('/src//index.ts/')).toEqual([
      { name: 'src', path: 'src', isFile: false },
      { name: 'index.ts', path: 'src/index.ts', isFile: true },
    ]);
  });

  test('empty path yields no segments', () => {
    expect(editorBreadcrumbSegments('')).toEqual([]);
    expect(editorBreadcrumbSegments('/')).toEqual([]);
  });
});
