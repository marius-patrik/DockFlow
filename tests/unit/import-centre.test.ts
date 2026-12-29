import { describe, expect, test } from 'bun:test';
import { parseBookmarksHtml } from '../../src/lib/import-centre/parse-bookmarks-html';
import { parseGitRepoUrl } from '../../src/lib/import-centre/parse-git-repo-url';
import { parseVscodeSettings } from '../../src/lib/import-centre/parse-vscode-settings';
import {
  parseSampleMarker,
  SAMPLE_CHAT_MESSAGES,
  SAMPLE_TABLE_ROWS,
  serializeSampleMarker,
} from '../../src/lib/sample-workspace/build-sample-files';

describe('import centre parsers (UX §1 preview)', () => {
  test('VS Code JSONC maps known keys, reports skipped and theme', () => {
    const preview = parseVscodeSettings(`{
      // comment
      "editor.fontSize": 15,
      "editor.minimap.enabled": false,
      "workbench.colorTheme": "Default Dark+",
      "some.extension.setting": true,
    }`);
    expect(preview.patch).toEqual({ 'editor.fontSize': 15, 'editor.minimap': false });
    expect(preview.theme).toBe('Default Dark+');
    expect(preview.skipped).toEqual(['some.extension.setting']);
  });

  test('bookmarks HTML keeps folders, dedupes, skips non-http', () => {
    const preview = parseBookmarksHtml(`
      <DL><DT><H3>Dev</H3><DL>
      <DT><A HREF="https://example.com">Example</A>
      <DT><A HREF="https://example.com">Dupe</A>
      <DT><A HREF="javascript:alert(1)">Bad</A>
      </DL></DL>`);
    expect(preview.bookmarks).toEqual([
      { title: 'Example', url: 'https://example.com', folder: 'Dev' },
    ]);
    expect(preview.skipped).toBe(2);
  });

  test('git repo forms all preview the same clone', () => {
    for (const input of [
      'owner/repo',
      'https://github.com/owner/repo.git',
      'git@github.com:owner/repo.git',
    ]) {
      expect(parseGitRepoUrl(input).fullName).toBe('owner/repo');
    }
    expect(() => parseGitRepoUrl('not a repo')).toThrow();
  });

  test('sample marker round-trips chat/table ids and legacy shape', () => {
    const marker = { dir: 'Sample workspace', conversationId: 7, table: 'sample_tasks' };
    expect(parseSampleMarker(serializeSampleMarker(marker))).toEqual(marker);
    expect(parseSampleMarker('Sample workspace')?.conversationId).toBeNull();
    expect(SAMPLE_CHAT_MESSAGES.length).toBe(2);
    expect(SAMPLE_TABLE_ROWS.length).toBe(3);
  });
});
