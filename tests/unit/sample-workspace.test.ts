import { describe, expect, test } from 'bun:test';
import {
  buildSampleFiles,
  SAMPLE_WORKSPACE_DIR,
} from '../../src/lib/sample-workspace/build-sample-files';

describe('sample workspace files', () => {
  test('every file lives under the one deletable folder and labels itself sample', () => {
    const files = buildSampleFiles();
    expect(files.length).toBe(4);
    for (const file of files) {
      expect(file.path.startsWith(`${SAMPLE_WORKSPACE_DIR}/`)).toBe(true);
      expect(file.content.toLowerCase()).toContain('sample');
    }
    expect(new Set(files.map((file) => file.path)).size).toBe(files.length);
  });

  test('covers document, diagram and table surfaces', () => {
    const paths = buildSampleFiles().map((file) => file.path);
    expect(paths.some((path) => path.endsWith('.md'))).toBe(true);
    expect(paths.some((path) => path.endsWith('.mmd'))).toBe(true);
    expect(paths.some((path) => path.endsWith('.csv'))).toBe(true);
  });
});
