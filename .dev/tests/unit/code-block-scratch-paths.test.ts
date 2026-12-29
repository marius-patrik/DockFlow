import { describe, expect, test } from 'bun:test';
import { codeBlockScratchPaths } from '../../../packages/client/src/lib/panel-ux/code-block-scratch-paths';

describe('codeBlockScratchPaths', () => {
  test('extension matches the fence language, aliases included', () => {
    expect(codeBlockScratchPaths('ts')[0]).toBe('.dockflow/snippets/agent-code.ts');
    expect(codeBlockScratchPaths('TypeScript')[0]).toBe('.dockflow/snippets/agent-code.ts');
    expect(codeBlockScratchPaths('python')[0]).toBe('.dockflow/snippets/agent-code.py');
    expect(codeBlockScratchPaths('bash')[0]).toBe('.dockflow/snippets/agent-code.sh');
  });

  test('candidates uniquify by suffix so snippets never overwrite', () => {
    expect(codeBlockScratchPaths('rust', 3)).toEqual([
      '.dockflow/snippets/agent-code.rs',
      '.dockflow/snippets/agent-code-2.rs',
      '.dockflow/snippets/agent-code-3.rs',
    ]);
  });

  test('unknown or missing language falls back to plain text', () => {
    expect(codeBlockScratchPaths(undefined)[0]).toBe('.dockflow/snippets/agent-code.txt');
    expect(codeBlockScratchPaths('brainfuck')[0]).toBe('.dockflow/snippets/agent-code.txt');
  });
});
