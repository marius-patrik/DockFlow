import { describe, expect, test } from 'bun:test';
import { registerCommand, runCommandById } from '../../../src/lib/keybindings';
import { commandArgumentError } from '../../../src/lib/palette/command-argument-error';

const path = { prompt: 'File path', placeholder: 'src/App.tsx' };

describe('commandArgumentError', () => {
  test('a filled required argument runs', () => {
    expect(commandArgumentError(path, 'src/App.tsx')).toBeNull();
  });

  test('an empty required argument explains itself inline', () => {
    expect(commandArgumentError(path, '  ')).toBe('File path is required');
  });

  test('an optional argument runs empty', () => {
    expect(commandArgumentError({ ...path, required: false }, '')).toBeNull();
  });
});

describe('runCommandById argument', () => {
  test('the collected value reaches the handler trimmed', () => {
    const seen: Array<string | undefined> = [];
    const dispose = registerCommand({
      id: 'test.open-by-path',
      label: 'Open file by path',
      category: 'Test',
      defaultBinding: '',
      argument: path,
      handler: (value) => seen.push(value),
    });
    expect(runCommandById('test.open-by-path', '  src/App.tsx ')).toBe(true);
    expect(seen).toEqual(['src/App.tsx']);
    dispose();
  });
});
