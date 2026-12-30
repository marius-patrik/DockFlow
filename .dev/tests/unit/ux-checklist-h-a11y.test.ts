import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import csPart16b from '../../../packages/client/src/i18n/cs/part-16b';
import enPart16c from '../../../packages/client/src/i18n/en/part-16c';
import skPart16b from '../../../packages/client/src/i18n/sk/part-16b';
import { nextRovingIndex } from '../../../packages/client/src/lib/accessibility/next-roving-index';
import { nextTabIndex } from '../../../packages/client/src/lib/accessibility/next-tab-index';

const read = (path: string) => readFileSync(path, 'utf8');

describe('roving tabindex resolution (UX §8)', () => {
  test('arrows wrap, Home/End jump, other keys pass through', () => {
    expect(nextRovingIndex(0, 'ArrowRight', 3)).toBe(1);
    expect(nextRovingIndex(2, 'ArrowRight', 3)).toBe(0);
    expect(nextRovingIndex(0, 'ArrowLeft', 3)).toBe(2);
    expect(nextRovingIndex(1, 'Home', 3)).toBe(0);
    expect(nextRovingIndex(1, 'End', 3)).toBe(2);
    expect(nextRovingIndex(1, 'ArrowDown', 3)).toBeNull();
    expect(nextRovingIndex(1, 'ArrowDown', 3, 'vertical')).toBe(2);
    expect(nextRovingIndex(1, 'a', 3)).toBeNull();
    expect(nextRovingIndex(0, 'ArrowRight', 0)).toBeNull();
  });

  test('every custom tablist/menu uses the roving handler with one tab stop', () => {
    for (const file of [
      'packages/client/src/components/ShellEditPanel.tsx',
      'packages/client/src/components/document/DocumentSidebar.tsx',
      'packages/client/src/components/pdf/PdfSidebar.tsx',
      'packages/client/src/components/document/DocumentShapesBar.tsx',
      'packages/client/src/components/document/DocumentTextBar.tsx',
      'packages/client/src/components/PinnedApps/part-01.tsx',
    ]) {
      const source = read(file);
      expect(source).toContain('handleRovingKeyDown');
      expect(source).toContain('tabIndex={');
    }
    // KiCad's sub-editor switcher is a global-toolbar submenu rendered
    // through the DropdownMenu primitive (built-in menu keyboard
    // handling), not a custom tablist in the panel.
    const kicad = read('packages/client/src/panels/KicadPanelSections.tsx');
    expect(kicad).toContain('useToolbarContributions');
    expect(kicad).toContain('submenu:');
    expect(read('packages/client/src/components/toolbar-items.tsx')).toContain(
      'DropdownMenuSubContent',
    );
    expect(read('packages/client/src/components/GlobalToolbar.tsx')).toContain(
      'DropdownMenuContent',
    );
  });
});

describe('keyboard tab move (UX §8 drag alternative)', () => {
  test('clamps at both ends', () => {
    expect(nextTabIndex(1, -1, 3)).toBe(0);
    expect(nextTabIndex(0, -1, 3)).toBe(0);
    expect(nextTabIndex(1, 1, 3)).toBe(2);
    expect(nextTabIndex(2, 1, 3)).toBe(2);
  });

  test('group header exposes move buttons wired to moveTo', () => {
    const source = read('packages/client/src/components/GroupHeaderActions.tsx');
    expect(source).toContain("t('a11y.moveTabLeft')");
    expect(source).toContain("t('a11y.moveTabRight')");
    expect(source).toContain('activePanel.api.moveTo({ group, index: target })');
  });
});

describe('focus ring + zoom/text-spacing CSS (UX §8)', () => {
  test('ring covers role controls and editable variants, focus scrolls clear', () => {
    const css = read('packages/client/src/focus-ring.css');
    for (const selector of [
      '[contenteditable=""]',
      '[contenteditable="plaintext-only"]',
      '[role="menuitem"]',
      '[role="option"]',
      '[role="treeitem"]',
      '[role="switch"]',
      '[role="slider"]',
      'scroll-margin: 8px',
    ])
      expect(css).toContain(selector);
  });

  test('text-size-adjust and label wrapping tolerate zoom/spacing overrides', () => {
    const css = read('packages/client/src/text-flow.css');
    expect(css).toContain('text-size-adjust: 100%');
    expect(css).toContain('overflow-wrap: anywhere');
    expect(css).toContain('@media (max-width: 40rem)');
  });
});

describe('live regions + canvas alternatives (UX §8)', () => {
  test('sync, music and agent completion announce via sr-only live text', () => {
    expect(read('packages/client/src/components/SyncStatusElement.tsx')).toContain(
      '<span className="sr-only">{label}</span>',
    );
    expect(read('packages/client/src/components/MusicStatusElement.tsx')).toContain(
      'role="status"',
    );
    const chat = read('packages/client/src/components/agent/agent-view.tsx');
    expect(chat).toContain("t('a11y.chatComplete')");
    expect(chat).toContain('role="status"');
  });

  test('diagram, PDF, image and UV canvases expose text alternatives', () => {
    const diagram = read('plugins/diagram/components/DiagramVisualEditor.tsx');
    expect(diagram).toContain('aria-describedby="diagram-canvas-summary"');
    expect(diagram).toContain("t('a11y.diagramSummary'");
    const pdf = read('packages/client/src/components/pdf/PdfPage.tsx');
    expect(pdf).toContain('aria-hidden="true"');
    expect(pdf).toContain("t('a11y.pdfPage'");
    expect(read('packages/client/src/panels/ImagePanelCanvasSection.tsx')).toContain(
      "t('a11y.imageCanvas')",
    );
    const uv = read('packages/client/src/components/blender/UvProperties.tsx');
    expect(uv).toContain("t('a11y.uvCanvas'");
    expect(uv).toContain('ArrowRight');
  });

  test('voice labels start with the visible text', () => {
    const source = read('packages/client/src/components/slide/SlideParagraphSection.tsx');
    expect(source).toContain('aria-label="Level: decrease list level"');
    expect(source).toContain('aria-label="Level: increase list level"');
  });
});

describe('input labels (UX §8)', () => {
  test('previously unlabelled clusters now carry accessible names', () => {
    for (const [file, label] of [
      [
        'packages/client/src/components/cad/DocumentsSection.tsx',
        "aria-label={t('cadDocs.displayUnit')}",
      ],
      [
        'packages/client/src/components/document/DocumentSidebar.tsx',
        "aria-label={t('document.paper')}",
      ],
      [
        'packages/client/src/components/video/VideoPlaybackDepthSection.tsx',
        "aria-label={t('video.playbackDepth.loop')}",
      ],
      [
        'packages/client/src/components/music/music-social-view.tsx',
        "aria-label={t('a11y.visibility')}",
      ],
      ['packages/client/src/components/image/OptionsSection.tsx', 'aria-label={field.label}'],
      ['packages/client/src/components/database/row-form-dialog.tsx', 'aria-label={column.name}'],
    ] as const)
      expect(read(file)).toContain(label);
  });
});

describe('a11y i18n parity (EN/CS/SK)', () => {
  test('every a11y key exists in all three locales', () => {
    const en = Object.keys(enPart16c.a11y).sort();
    expect(Object.keys(csPart16b.a11y).sort()).toEqual(en);
    expect(Object.keys(skPart16b.a11y).sort()).toEqual(en);
    expect(en.length).toBeGreaterThan(30);
  });
});
