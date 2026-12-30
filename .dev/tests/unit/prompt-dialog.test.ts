import { describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { currentPrompt } from '../../../packages/client/src/lib/prompt/current-prompt';
import { promptText } from '../../../packages/client/src/lib/prompt/prompt-text';
import { resolvePrompt } from '../../../packages/client/src/lib/prompt/resolve-prompt';
import { tsStructure } from '../../scripts/ts-structure';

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

  test('options pass through exactly (labels, placeholder, description, inputMode)', async () => {
    const pending = promptText({
      title: 'Offset',
      initialValue: '10',
      confirmLabel: 'Apply',
      cancelLabel: 'Skip',
      placeholder: 'pt',
      description: 'Negative insets',
      inputMode: 'decimal',
    });
    const head = currentPrompt();
    expect({
      title: head?.title,
      initialValue: head?.initialValue,
      confirmLabel: head?.confirmLabel,
      cancelLabel: head?.cancelLabel,
      placeholder: head?.placeholder,
      description: head?.description,
      inputMode: head?.inputMode,
    }).toEqual({
      title: 'Offset',
      initialValue: '10',
      confirmLabel: 'Apply',
      cancelLabel: 'Skip',
      placeholder: 'pt',
      description: 'Negative insets',
      inputMode: 'decimal',
    });
    resolvePrompt(head?.id ?? -1, '12');
    expect(await pending).toBe('12');
  });

  test('tree-wide: zero native prompt/confirm/alert call sites in client source', () => {
    const scan = spawnSync(
      'git',
      [
        'grep',
        '-lE',
        'window\\.(prompt|confirm|alert)[[:space:]]*\\(',
        '--',
        'packages/client/src',
      ],
      { encoding: 'utf8' },
    );
    expect(scan.stdout.trim().split('\n').filter(Boolean)).toEqual([]);
    const app = tsStructure(readFileSync('packages/client/src/App.tsx', 'utf8'));
    expect(app.jsxUsages).toContain('PromptDialogHost');
  });
});
