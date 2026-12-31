import { describe, expect, test } from 'bun:test';
import {
  matchesOutFiles,
  normalizeDebugPath,
  resolveGeneratedPath,
  resolveSourcePath,
  type SourcePathMapping,
  validateOutFilePatterns,
  validateSourcePathMappings,
} from '../../../packages/client/src/lib/debug-source-map';

const dist: SourcePathMapping = { from: '/app/dist', to: '/home/me/src' };
const webpack: SourcePathMapping = { from: 'webpack:///./*', to: '/home/me/src/*' };

describe('debug source-path mapping (PLAN 45)', () => {
  test('normalises separators, dot segments and drive letters', () => {
    expect(normalizeDebugPath('C:\\app\\.\\dist\\..\\src\\a.ts')).toBe('C:/app/src/a.ts');
    expect(normalizeDebugPath('/app//dist/./a.js/')).toBe('/app/dist/a.js');
    expect(normalizeDebugPath('/../etc/passwd')).toBe('/etc/passwd');
    expect(normalizeDebugPath('../a/../b')).toBe('../b');
    expect(normalizeDebugPath('webpack:///./src/a.ts')).toBe('webpack://src/a.ts');
  });

  test('prefix mapping translates generated to source and back', () => {
    expect(resolveSourcePath('/app/dist/ui/a.js', [dist])?.path).toBe('/home/me/src/ui/a.js');
    expect(resolveSourcePath('/app/dist', [dist])?.path).toBe('/home/me/src');
    expect(resolveGeneratedPath('/home/me/src/ui/a.js', [dist])?.path).toBe('/app/dist/ui/a.js');
  });

  test('prefix match is segment-boundary aware and case-sensitive', () => {
    expect(resolveSourcePath('/app/dist2/a.js', [dist])).toBeNull();
    expect(resolveSourcePath('/APP/dist/a.js', [dist])).toBeNull();
    expect(resolveSourcePath('/elsewhere/a.js', [dist])).toBeNull();
  });

  test('wildcard mapping captures across segments, both directions', () => {
    expect(resolveSourcePath('webpack:///./ui/deep/a.ts', [webpack])?.path).toBe(
      '/home/me/src/ui/deep/a.ts',
    );
    expect(resolveGeneratedPath('/home/me/src/ui/deep/a.ts', [webpack])?.path).toBe(
      'webpack://ui/deep/a.ts',
    );
    // The `./` in the pattern is a dot segment and collapses, so any
    // webpack:// path maps; a different scheme does not.
    expect(resolveSourcePath('webpack://other/a.ts', [webpack])?.path).toBe(
      '/home/me/src/other/a.ts',
    );
    expect(resolveSourcePath('vite:///src/a.ts', [webpack])).toBeNull();
  });

  test('longest literal prefix wins regardless of declaration order', () => {
    const nested: SourcePathMapping = { from: '/app/dist/vendor', to: '/vendor/src' };
    expect(resolveSourcePath('/app/dist/vendor/a.js', [dist, nested])?.path).toBe(
      '/vendor/src/a.js',
    );
    expect(resolveSourcePath('/app/dist/vendor/a.js', [nested, dist])?.path).toBe(
      '/vendor/src/a.js',
    );
    expect(resolveSourcePath('/app/dist/vendor/a.js', [dist, nested])?.mapping).toBe(nested);
  });

  test('invalid mappings are named and never match', () => {
    const bad: SourcePathMapping[] = [
      { from: '', to: '/src' },
      { from: '/app/build', to: ' ' },
      { from: '${workspaceFolder}/dist', to: '/src' },
      { from: '/app/*/x/*', to: '/src/*' },
      { from: '/app/*', to: '/src' },
      dist,
      { from: '/app/dist/', to: '/other' },
    ];
    expect(validateSourcePathMappings(bad).map((issue) => issue.code)).toEqual([
      'empty-from',
      'empty-to',
      'unresolved-variable',
      'multiple-wildcards',
      'wildcard-mismatch',
      'duplicate-from',
    ]);
    expect(resolveSourcePath('/app/dist/a.js', bad.slice(0, 5))).toBeNull();
    expect(validateSourcePathMappings([dist, webpack])).toEqual([]);
  });

  test('outFiles globs: segment, spanning, negation, last match wins', () => {
    const patterns = ['/app/dist/**/*.js', '!/app/dist/vendor/**'];
    expect(matchesOutFiles('/app/dist/a.js', patterns)).toBe(true);
    expect(matchesOutFiles('/app/dist/ui/deep/a.js', patterns)).toBe(true);
    expect(matchesOutFiles('/app/dist/vendor/a.js', patterns)).toBe(false);
    expect(matchesOutFiles('/app/dist/a.css', patterns)).toBe(false);
    expect(matchesOutFiles('/app/dist/ui/a.js', ['/app/dist/*.js'])).toBe(false);
    expect(matchesOutFiles('/app/dist/a1.js', ['/app/dist/a?.js'])).toBe(true);
    expect(matchesOutFiles('/app/dist/a.js', ['!/app/dist/**', '/app/dist/a.js'])).toBe(true);
  });

  test('invalid outFiles patterns are named and never match', () => {
    expect(
      validateOutFilePatterns(['', '!', '${workspaceFolder}/dist/**', '/ok/**']).map(
        (issue) => issue.code,
      ),
    ).toEqual(['empty-out-file-pattern', 'empty-out-file-pattern', 'unresolved-variable']);
    expect(matchesOutFiles('/app/dist/a.js', ['${workspaceFolder}/dist/**'])).toBe(false);
  });
});
