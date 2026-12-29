import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { currentPrompt, resolvePrompt } from '../../../packages/client/src/lib/prompt/prompt-store';
import { promptText } from '../../../packages/client/src/lib/prompt/prompt-text';

describe('shared prompt dialog queue', () => {
  test('confirm resolves the entered string, empty included', async () => {
    const pending = promptText({ title: 'Rename', initialValue: 'old' });
    const head = currentPrompt();
    expect(head?.title).toBe('Rename');
    expect(head?.initialValue).toBe('old');
    resolvePrompt(head?.id ?? -1, '');
    expect(await pending).toBe('');
    expect(currentPrompt()).toBeNull();
  });

  test('cancel resolves null and stale ids are no-ops', async () => {
    const first = promptText({ title: 'First' });
    const second = promptText({ title: 'Second' });
    const head = currentPrompt();
    resolvePrompt((head?.id ?? 0) + 999, 'stale');
    expect(currentPrompt()?.title).toBe('First');
    resolvePrompt(head?.id ?? -1, null);
    expect(await first).toBeNull();
    expect(currentPrompt()?.title).toBe('Second');
    resolvePrompt(currentPrompt()?.id ?? -1, 'done');
    expect(await second).toBe('done');
  });

  test('migrated rename sites no longer call native window.prompt', () => {
    for (const file of [
      'packages/client/src/panels/MusicPanel/music-panel-views.tsx',
      'packages/client/src/components/video/VideoPlaylistSection.tsx',
      'packages/client/src/components/github/refs/part-01.tsx',
      'packages/client/src/components/illustrator/SelectionPanel.tsx',
    ]) {
      const source = readFileSync(file, 'utf8');
      expect(source).not.toContain('window.prompt');
      expect(source).toContain('promptText');
    }
    const app = readFileSync('packages/client/src/App.tsx', 'utf8');
    expect(app).toContain('<PromptDialogHost />');
  });
});
