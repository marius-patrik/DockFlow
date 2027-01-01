import { describe, expect, test } from 'bun:test';
import {
  COACH_MARK_IDS,
  COACH_MARK_STORAGE_KEY,
} from '../../../packages/client/src/lib/coach-marks/coach-mark-registry';
import { coachMarkSeedEntries } from '../../scripts/coach-mark-seed-entries';
import { planScreenshots } from '../../scripts/plan-screenshots';
import {
  AGENT_MODEL_PICKER_SELECTOR,
  AGENT_NEW_CONVERSATION_LABEL,
  COMMENT_MARKER,
  MAX_SURFACES,
  planScreenshots as planWithExisting,
  SCREENSHOT_SURFACES,
  SIGN_IN_BUTTON_TEXT,
  surfacePanel,
} from '../../scripts/pr-screenshots';
import { resolveDiffBase } from '../../scripts/resolve-diff-base';
import {
  canonicalScreenshotPath,
  checkCanonicalScreenshots,
} from '../../scripts/screenshot-canonical';
import { screenshotComment } from '../../scripts/screenshot-comment';
import { screenshotSummary } from '../../scripts/screenshot-summary';

describe('PR screenshot surface planning', () => {
  test('panel and component changes map to their surfaces, shell first', () => {
    const plan = planScreenshots([
      'plugins/music/components/music/music-playlist-io-view.tsx',
      'packages/client/src/components/Omnibar.tsx',
      'plugins/document/components/DocumentPanel.tsx',
      'packages/server/src/index.ts',
      '.agents/TODO.md',
    ]);
    expect(plan.surfaces.map((s) => s.id)).toEqual(['shell', 'document', 'music']);
    expect(plan.uiFiles).toHaveLength(3);
    expect(plan.omitted).toEqual([]);
  });

  test('theme and settings changes capture shell and the one Preferences app', () => {
    const plan = planScreenshots([
      'packages/client/src/index.css',
      'plugins/preferences/components/ThemeSection.tsx',
    ]);
    expect(plan.surfaces.map((s) => s.id)).toEqual(['shell', 'preferences']);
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
    // Agent too: its capture opens a model conversation so the
    // composer toolbar (model picker, gateway status) is in frame.
    expect(plan.surfaces.map((s) => s.id)).toEqual(['shell', 'agent']);
  });

  test('agent capture requires the model picker in frame (#1851)', () => {
    expect(AGENT_MODEL_PICKER_SELECTOR).toBe('[aria-label^="Model:"]');
    expect(AGENT_NEW_CONVERSATION_LABEL).toBe('New agent');
    const plan = planScreenshots(['plugins/agent/components/agent/agent-view-model-picker.tsx']);
    expect(plan.surfaces.map((s) => s.id)).toEqual(['agent']);
  });

  test('surfaces cap at the maximum and omitted surfaces are named', () => {
    const plan = planScreenshots([
      'plugins/explorer/components/FileExplorerPanel.tsx',
      'plugins/git/components/GitPanel.tsx',
      'plugins/forge/components/GitHubPanel.tsx',
      'plugins/diagram/components/FlowPanel.tsx',
      'packages/client/src/panels/DatabasePanel.tsx',
      'packages/client/src/panels/ChatPanel.tsx',
      'plugins/browser/components/BrowserPanel.tsx',
      'packages/client/src/panels/MusicPanel.tsx',
    ]);
    expect(plan.surfaces).toHaveLength(MAX_SURFACES);
    expect(plan.omitted).toEqual(['browser', 'music']);
  });
});

describe('PR screenshot surface verification', () => {
  test('every non-shell surface maps to the e2e panel it must render', () => {
    for (const surface of SCREENSHOT_SURFACES) {
      if (surface.id === 'shell') expect(surfacePanel(surface)).toBeUndefined();
      else expect(surfacePanel(surface)?.title).toBeDefined();
    }
    const cad = SCREENSHOT_SURFACES.find((surface) => surface.id === 'cad');
    expect(cad && surfacePanel(cad)).toEqual({ id: 'cad', title: 'CAD', probe: 'CAD' });
  });
});

describe('PR screenshot comment', () => {
  test('renders inline images, failures, errors and the update marker', () => {
    const comment = screenshotComment({
      repo: 'example-org/example-repo',
      pr: 706,
      branch: 'agent/example',
      sha: 'abcdef1234567890',
      captured: [
        { id: 'shell', label: 'Shell', file: 'shell.png', opened: true, errors: [] },
        { id: 'music', label: 'Music', file: null, opened: false, errors: ['boom'] },
      ],
      omitted: ['video'],
      artifactUrl: 'https://github.com/example-org/example-repo/actions/runs/1',
    });
    expect(comment).toContain(COMMENT_MARKER);
    expect(comment).toContain(
      '![Shell](https://raw.githubusercontent.com/example-org/example-repo/agent/example/.dev/screenshots/shell.png?v=abcdef1234567890)',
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
      'plugins/keychain/components/item-editor.tsx',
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
    expect(planScreenshots(['plugins/document/components/DocumentPanel.tsx']).keepTour).toBe(false);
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

  test('summary renders inline images from the canonical dev files', () => {
    const sha = 'abcdef1234567890';
    const summary = screenshotSummary({
      repo: 'example-org/example-repo',
      sha,
      captured: [
        { id: 'shell', label: 'Shell', file: 'shell.png', opened: true, errors: [] },
        { id: 'music', label: 'Music', file: null, opened: false, errors: ['boom'] },
      ],
      omitted: ['video'],
    });
    expect(summary).toContain('## Dev landing screenshots');
    expect(summary).toContain(
      '![Shell](https://raw.githubusercontent.com/example-org/example-repo/dev/.dev/screenshots/shell.png?v=abcdef1234567890)',
    );
    expect(summary).toContain('Capture failed for this surface');
    expect(summary).toContain('Console errors: `boom`');
    expect(summary).toContain('also changed: video');
  });
});

describe('canonical screenshots: one per surface, replaced in place', () => {
  test('canonical path is flat under .dev/screenshots by surface id', () => {
    expect(canonicalScreenshotPath('shell')).toBe('.dev/screenshots/shell.png');
    expect(canonicalScreenshotPath('source-control')).toBe('.dev/screenshots/source-control.png');
  });

  test('gate accepts exactly one canonical file per surface plus README', () => {
    expect(
      checkCanonicalScreenshots(['README.md', 'shell.png', 'music.png'], ['shell', 'music']),
    ).toEqual([]);
  });

  test('gate names missing, extra, duplicate and nested entries', () => {
    const problems = checkCanonicalScreenshots(
      ['shell.png', 'shell.png', 'pr-1/shell.png', 'old-shell.png'],
      ['shell', 'problems'],
    );
    expect(problems).toContain('duplicate screenshot entry: shell.png');
    expect(problems).toContain('nested screenshot entry (canonical is flat): pr-1/shell.png');
    expect(problems).toContain(
      'non-canonical screenshot: old-shell.png (expected exactly one <surface-id>.png per registered surface)',
    );
    expect(problems).toContain('missing canonical screenshot: .dev/screenshots/problems.png');
  });

  test('a surface with no canonical screenshot yet is always planned', () => {
    const plan = planWithExisting(
      ['packages/server/src/index.ts'],
      // every surface except problems already has its canonical file
      [
        'shell',
        'explorer',
        'source-control',
        'repository',
        'diagram',
        'database',
        'agent',
        'browser',
        'keychain',
        'document',
        'code',
        'image',
        'slide',
        'sheet',
        'vector',
        'terminal',
        'remote',
        'blender',
        'pcb',
        'cad',
        'music',
        'video',
        'preferences',
        'appearance',
        'layout',
      ],
    );
    expect(plan.surfaces.map((surface) => surface.id)).toEqual(['problems']);
  });
});

describe('PR screenshot sign-in locator', () => {
  test('matches the account Sign in button exactly, never the statusbar git prompt', () => {
    expect(SIGN_IN_BUTTON_TEXT.test('Sign in')).toBe(true);
    expect(SIGN_IN_BUTTON_TEXT.test('sign in for git')).toBe(false);
    expect(SIGN_IN_BUTTON_TEXT.test('Sign in to browse files')).toBe(false);
  });
});
