import { describe, expect, test } from 'bun:test';
import path from 'node:path';
import { resolveTool } from '../../../packages/server/src/resolve-tool';
import { toolCandidates } from '../../../packages/server/src/tool-candidates';

const env = { repoDir: '/srv/dockflow', home: '/home/someone' };

describe('tool-path (anyone)', () => {
  test('no hardcoded user; workspace tools first, then repo, then home', () => {
    const candidates = toolCandidates(['music', 'yt-dlp'], env);
    expect(candidates[0]).toBe('/srv/dockflow/tools/music/yt-dlp');
    expect(candidates).toContain('/srv/dockflow/tools/music/yt-dlp');
    expect(candidates).toContain('/home/someone/workspace/tools/music/yt-dlp');
    expect(candidates).toEqual([
      '/srv/dockflow/tools/music/yt-dlp',
      '/tools/music/yt-dlp',
      '/home/someone/workspace/tools/music/yt-dlp',
      '/home/someone/.dockflow/tools/music/yt-dlp',
    ]);
  });
  test('DOCKFLOW_TOOLS_DIR and explicit binary override win', () => {
    expect(toolCandidates(['x'], { ...env, toolsDir: '/opt/tools' })[0]).toBe('/opt/tools/x');
    expect(resolveTool(['x'], '/usr/bin/x', env, () => false)).toBe('/usr/bin/x');
  });
  test('first existing candidate wins; else bare name for PATH', () => {
    const target = path.join('/home/someone', 'workspace', 'tools', 'x');
    expect(resolveTool(['x'], undefined, env, (c) => c === target)).toBe(target);
    expect(resolveTool(['x'], undefined, env, () => false)).toBe('x');
  });
});
