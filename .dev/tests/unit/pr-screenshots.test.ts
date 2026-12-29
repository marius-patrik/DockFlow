import { describe, expect, test } from 'bun:test';
import {
  COMMENT_MARKER,
  MAX_SURFACES,
  planScreenshots,
  screenshotComment,
} from '../../scripts/pr-screenshots';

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
      'packages/client/src/panels/FlowPanel.tsx',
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
