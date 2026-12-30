import { describe, expect, test } from 'bun:test';
import {
  COACH_MARK_IDS,
  COACH_MARK_STORAGE_KEY,
} from '../../../packages/client/src/lib/coach-marks/coach-mark-registry';
import { coachMarkSeedEntries } from '../../scripts/coach-mark-seed-entries';
import { devScreenshotPrefix } from '../../scripts/dev-screenshot-prefix';
import { planScreenshots } from '../../scripts/plan-screenshots';
import { COMMENT_MARKER, MAX_SURFACES, SIGN_IN_BUTTON_TEXT } from '../../scripts/pr-screenshots';
import { resolveDiffBase } from '../../scripts/resolve-diff-base';
import { screenshotComment } from '../../scripts/screenshot-comment';
import { screenshotSummary } from '../../scripts/screenshot-summary';

describe('PR screenshot surface planning', () => {
  test('panel and component changes map to their surfaces, shell first', () => {
    const plan = planScreenshots([
      'packages/client/src/components/music/music-playlist-io-view.tsx',
      'packages/client/src/components/Omnibar.tsx',
      'packages/client/src/panels/DocumentPanel.tsx',
      'packages/server/src/index.ts',
      '.agents/TODO.md',
    ]);
    expect(plan.surfaces.map((s) => s.id)).toEqual(['shell', 'document', 'music']);
    expect(plan.uiFiles).toHaveLength(3);
    expect(plan.omitted).toEqual([]);
  });

  test('theme and settings changes capture shell, Appearance and Preferences', () => {
    const plan = planScreenshots([
      'packages/client/src/index.css',
      'packages/client/src/components/settings/ThemeSection.tsx',
    ]);
    expect(plan.surfaces.map((s) => s.id)).toEqual(['shell', 'preferences', 'appearance']);
  });

  test('non-UI changes plan no screenshots', () => {
    const plan = planScreenshots([
      '.dev/scripts/land-all.ts',
      '.dev/tests/unit/ci-efficiency.test.ts',
      'packages/server/src/agent.ts',
      'README.md',
    ]);
    expect(plan.surfaces).toEqual([]);
    expect(plan.uiFiles).toEqual([]);
  });

  test('the screenshot mechanism itself maps to shell so its PR proves itself', () => {
    const plan = planScreenshots([
      '.github/workflows/pr-screenshots.yml',
      '.dev/scripts/pr-screenshots.ts',
    ]);
    expect(plan.surfaces.map((s) => s.id)).toEqual(['shell']);
  });

  test('surfaces cap at the maximum and omitted surfaces are named', () => {
    const plan = planScreenshots([
      'packages/client/src/panels/FileExplorerPanel.tsx',
      'packages/client/src/panels/GitPanel.tsx',
      'packages/client/src/panels/GitHubPanel.tsx',
      'plugins/diagram/components/FlowPanel.tsx',
      'packages/client/src/panels/DatabasePanel.tsx',
      'packages/client/src/panels/ChatPanel.tsx',
      'packages/client/src/panels/BrowserPanel.tsx',
      'packages/client/src/panels/MusicPanel.tsx',
    ]);
    expect(plan.surfaces).toHaveLength(MAX_SURFACES);
    expect(plan.omitted).toEqual(['browser', 'music']);
  });
});

describe('PR screenshot comment', () => {
  test('renders inline images, failures, errors and the update marker', () => {
    const comment = screenshotComment({
      repo: 'example-org/example-repo',
      pr: 706,
      sha: 'abcdef1234567890',
      captured: [
        { id: 'shell', label: 'Shell', file: 'shell.png', errors: [] },
        { id: 'music', label: 'Music', file: null, errors: ['boom'] },
      ],
      omitted: ['video'],
      artifactUrl: 'https://github.com/example-org/example-repo/actions/runs/1',
    });
    expect(comment).toContain(COMMENT_MARKER);
    expect(comment).toContain(
      '![Shell](https://raw.githubusercontent.com/example-org/example-repo/screenshots/pr-706/shell.png?v=abcdef1234567890)',
    );
    expect(comment).toContain('Capture failed for this surface');
    expect(comment).toContain('Console errors: `boom`');
    expect(comment).toContain('also changed: video');
    expect(comment).toContain('abcdef123');
  });
});

describe('PR screenshot tour handling', () => {
  test('keychain component changes capture the keychain surface', () => {
    const plan = planScreenshots([
      'packages/client/src/components/keychain/item-editor.tsx',
      'packages/client/src/components/GlobalToolbar.tsx',
    ]);
    expect(plan.surfaces.map((surface) => surface.id)).toEqual(['shell', 'keychain']);
    expect(plan.keepTour).toBe(false);
  });

  test('coach-mark changes keep the tour in frame, other changes seed it seen', () => {
    expect(planScreenshots(['packages/client/src/components/CoachMarks.tsx']).keepTour).toBe(true);
    expect(
      planScreenshots(['packages/client/src/lib/coach-marks/place-coach-mark.ts']).keepTour,
    ).toBe(true);
    expect(planScreenshots(['packages/client/src/panels/DocumentPanel.tsx']).keepTour).toBe(false);
  });

  test('seed entries mark every coach mark seen under the anonymous scoped mirror key', () => {
    // readScopedMirror reads `<base>:anonymous` before sign-in and
    // adopts it into the account key on the first signed-in read;
    // the bare legacy key is never read anonymously.
    expect(coachMarkSeedEntries()).toEqual([
      [`${COACH_MARK_STORAGE_KEY}:anonymous`, JSON.stringify(COACH_MARK_IDS)],
    ]);
    const coachMarkIdsIds = [...COACH_MARK_IDS];
    expect(new Set(coachMarkIdsIds).size).toBe(coachMarkIdsIds.length);
    expect([...coachMarkIdsIds].sort()).toEqual([
      'context-menus',
      'global-toolbar',
      'omnibar',
      'pinned-placement',
    ]);
  });
});

describe('dev landing screenshots', () => {
  test('landing batch diffs before...after, first push diffs the head commit', () => {
    expect(resolveDiffBase('abc123', 'def456')).toBe('abc123');
    expect(resolveDiffBase('0000000000000000000000000000000000000000', 'def456')).toBe('def456^');
    expect(resolveDiffBase(undefined, 'HEAD')).toBe('HEAD^');
    expect(resolveDiffBase('', 'HEAD')).toBe('HEAD^');
  });

  test('summary renders inline images under the dev-<sha> prefix', () => {
    const sha = 'abcdef1234567890';
    expect(devScreenshotPrefix(sha)).toBe('dev-abcdef123');
    const summary = screenshotSummary({
      repo: 'example-org/example-repo',
      sha,
      captured: [
        { id: 'shell', label: 'Shell', file: 'shell.png', errors: [] },
        { id: 'music', label: 'Music', file: null, errors: ['boom'] },
      ],
      omitted: ['video'],
    });
    expect(summary).toContain('## Dev landing screenshots');
    expect(summary).toContain(
      '![Shell](https://raw.githubusercontent.com/example-org/example-repo/screenshots/dev-abcdef123/shell.png?v=abcdef1234567890)',
    );
    expect(summary).toContain('Capture failed for this surface');
    expect(summary).toContain('Console errors: `boom`');
    expect(summary).toContain('also changed: video');
  });
});

describe('PR screenshot sign-in locator', () => {
  test('matches the account Sign in button exactly, never the statusbar git prompt', () => {
    expect(SIGN_IN_BUTTON_TEXT.test('Sign in')).toBe(true);
    expect(SIGN_IN_BUTTON_TEXT.test('sign in for git')).toBe(false);
    expect(SIGN_IN_BUTTON_TEXT.test('Sign in to browse files')).toBe(false);
  });
});
