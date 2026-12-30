import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { type ResumableAudioContext, resumeAudioContext } from '@/lib/resume-audio-context';
import { tsStructure } from '../../scripts/ts-structure';

function fakeContext(state: AudioContextState, reject = false) {
  const context: ResumableAudioContext & { resumes: number } = {
    state,
    resumes: 0,
    resume() {
      this.resumes += 1;
      return reject
        ? Promise.reject(new Error('Cannot resume a closed AudioContext'))
        : Promise.resolve();
    },
  };
  return context;
}

describe('resumeAudioContext', () => {
  test('closed and running contexts are never resumed', () => {
    for (const state of ['closed', 'running'] as const) {
      const context = fakeContext(state);
      expect(resumeAudioContext(context)).toBe(false);
      expect(context.resumes).toBe(0);
    }
    expect(resumeAudioContext(null)).toBe(false);
    expect(resumeAudioContext(undefined)).toBe(false);
  });

  test('suspended context resumes; rejection is swallowed', async () => {
    const suspended = fakeContext('suspended');
    expect(resumeAudioContext(suspended)).toBe(true);
    expect(suspended.resumes).toBe(1);

    // A context closing mid-flight rejects: no unhandled rejection.
    const racing = fakeContext('suspended', true);
    expect(resumeAudioContext(racing)).toBe(true);
    await Promise.resolve();
  });

  test('music wiring: guarded resume, closed graph dropped, deferred close', () => {
    const structure = (file: string) =>
      tsStructure(readFileSync(path.join(process.cwd(), file), 'utf8'));
    const playback = structure(
      'packages/client/src/panels/MusicPanel/use-music-panel-playback.tsx',
    );
    expect(playback.callArgs).toContain('resumeAudioContext(graphRef.current?.ctx)');
    const core = structure('packages/client/src/panels/MusicPanel/use-music-panel-core.tsx');
    expect(core.comparisons).toContain("graphRef.current?.ctx.state === 'closed'");
    const shell = structure('packages/client/src/panels/MusicPanel/use-music-panel-shell.tsx');
    // StrictMode remount cancels the pending close instead of
    // closing the live graph the media element is bound to.
    expect(shell.identifiers).toContain('pendingGraphCloseRef');
    expect(shell.callArgs).toContain('clearTimeout(pendingGraphCloseRef.current)');
  });
});
