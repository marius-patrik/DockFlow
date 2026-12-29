import { describe, expect, test } from 'bun:test';
import {
  buildSampleFiles,
  SAMPLE_WORKSPACE_DIR,
} from '../../../packages/client/src/lib/sample-workspace/build-sample-files';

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

import {
  SAMPLE_CHAT_TITLE,
  SAMPLE_TABLE,
  SAMPLE_TABLE_ROWS,
} from '../../../packages/client/src/lib/sample-workspace/build-sample-files';
import { parseSampleMarker } from '../../../packages/client/src/lib/sample-workspace/parse-sample-marker';
import { serializeSampleMarker } from '../../../packages/client/src/lib/sample-workspace/serialize-sample-marker';

describe('sample marker (chat + database table)', () => {
  test('round-trips what delete must remove', () => {
    const marker = { dir: SAMPLE_WORKSPACE_DIR, conversationId: 42, tableCreated: true };
    expect(parseSampleMarker(serializeSampleMarker(marker))).toEqual(marker);
  });

  test('legacy bare-folder marker deletes only the folder', () => {
    expect(parseSampleMarker(SAMPLE_WORKSPACE_DIR)).toEqual({
      dir: SAMPLE_WORKSPACE_DIR,
      conversationId: null,
      tableCreated: false,
    });
    expect(parseSampleMarker('{"dir":"elsewhere"}')).toBeNull();
    expect(parseSampleMarker('not json')).toBeNull();
    expect(parseSampleMarker(null)).toBeNull();
  });

  test('seeded chat and table are clearly labelled sample content', () => {
    expect(SAMPLE_CHAT_TITLE.toLowerCase()).toContain('sample');
    expect(SAMPLE_TABLE.name).toContain('sample');
    const sampleTableRowsIds = SAMPLE_TABLE_ROWS.map((entry) => entry.task);
    expect(new Set(sampleTableRowsIds).size).toBe(sampleTableRowsIds.length);
    expect([...sampleTableRowsIds].sort()).toEqual([
      'Sample task one',
      'Sample task three',
      'Sample task two',
    ]);
    for (const row of SAMPLE_TABLE_ROWS) expect(row.task?.toLowerCase()).toContain('sample');
  });
});
