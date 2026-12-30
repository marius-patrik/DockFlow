import { describe, expect, test } from 'bun:test';
import { commandArgumentError } from '../../../packages/client/src/lib/palette/command-argument-error';
import { registerCommand } from '../../../packages/client/src/lib/register-command';
import { runCommandById } from '../../../packages/client/src/lib/run-command-by-id';

const path = { prompt: 'File path', placeholder: 'packages/client/src/App.tsx' };

describe('commandArgumentError', () => {
  test('a filled required argument runs', () => {
    expect(commandArgumentError(path, 'packages/client/src/App.tsx')).toBeNull();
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
    expect(runCommandById('test.open-by-path', '  packages/client/src/App.tsx ')).toBe(true);
    expect(seen).toEqual(['packages/client/src/App.tsx']);
    dispose();
  });
});
