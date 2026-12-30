import { describe, expect, test } from 'bun:test';
import path from 'node:path';
import { sourceFallbackMode } from '../../../packages/client/src/lib/document/source-fallback-mode';
import { assistantBridgeDir } from '../../../packages/server/src/assistant-bridge-dir';
import { resolveTool } from '../../../packages/server/src/resolve-tool';
import { toolCandidates } from '../../../packages/server/src/tool-candidates';
import { toolFileName } from '../../../packages/server/src/tool-file-name';

describe('desktop paths (shallow Windows checkout)', () => {
  test('repo tools first, never C:\\Users\\tools for a shallow checkout', () => {
    const candidates = toolCandidates(['pandoc-3.8.2.1', 'pandoc'], {
      repoDir: 'C:\\Users\\user\\dockflow',
      home: 'C:\\Users\\user',
      platform: 'win32',
    });
    expect(candidates[0]).toContain(path.join('dockflow', 'tools'));
    expect(candidates[0]).toEndWith('pandoc.exe');
  });
  test('windows binary name and PATH fallback', () => {
    expect(toolFileName('pandoc', 'win32')).toBe('pandoc.exe');
    expect(toolFileName('pandoc', 'linux')).toBe('pandoc');
    expect(
      resolveTool(['pandoc-3.8.2.1', 'pandoc'], undefined, { platform: 'win32' }, () => false),
    ).toBe('pandoc.exe');
  });
  test('assistant mailbox defaults inside repo data, legacy kept when present', () => {
    expect(assistantBridgeDir('/srv/dockflow', {}, () => false)).toBe(
      path.join('/srv/dockflow', 'data', 'assistant-bridge'),
    );
    expect(assistantBridgeDir('/w/projects/dockflow', {}, () => true)).toBe(
      path.resolve('/w/projects/dockflow', '..', '..', 'assistant-bridge'),
    );
    expect(assistantBridgeDir('/srv/dockflow', { ASSISTANT_BRIDGE_DIR: '/mail' })).toBe('/mail');
  });
  test('CONTRIBUTING.md opens as markdown source without pandoc', () => {
    expect(sourceFallbackMode('md')).toBe('markdown');
    expect(sourceFallbackMode('typ')).toBe('typst');
    expect(sourceFallbackMode('docx')).toBeNull();
  });
});
