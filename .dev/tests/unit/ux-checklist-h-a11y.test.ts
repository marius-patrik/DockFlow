import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import csPart16b from '../../../packages/client/src/i18n/cs/part-16b';
import enPart16c from '../../../packages/client/src/i18n/en/part-16c';
import skPart16b from '../../../packages/client/src/i18n/sk/part-16b';
import { handleRovingKeyDown } from '../../../packages/client/src/lib/accessibility/handle-roving-key-down';
import { nextRovingIndex } from '../../../packages/client/src/lib/accessibility/next-roving-index';
import { nextTabIndex } from '../../../packages/client/src/lib/accessibility/next-tab-index';
import { parseCss } from '../../scripts/css-rules';
import { tsStructure } from '../../scripts/ts-structure';

const read = (path: string) => readFileSync(path, 'utf8');
const structure = (path: string) => tsStructure(read(path));
const hasJsx = (path: string, fragment: string) =>
  structure(path).jsxUsages.some((usage) => usage.includes(fragment));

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
      'plugins/layout/components/ShellEditPanel.tsx',
      'plugins/document/components/document/DocumentSidebar.tsx',
      'plugins/document/components/pdf/PdfSidebar.tsx',
      'plugins/document/components/document/DocumentShapesBar.tsx',
      'plugins/document/components/document/DocumentTextBar.tsx',
      'packages/client/src/components/PinnedApps/part-01.tsx',
    ]) {
      const parsed = structure(file);
      expect(parsed.identifiers, file).toContain('handleRovingKeyDown');
      expect(
        parsed.jsxUsages.some((usage) => usage.includes('tabIndex={')),
        file,
      ).toBe(true);
    }
  });

  test('handler moves the one tab stop, focuses and activates, skips disabled', () => {
    const focused: number[] = [];
    const clicked: number[] = [];
    const items = [0, 1, 2].map((index) => ({
      tabIndex: index === 0 ? 0 : -1,
      hasAttribute: (name: string) => name === 'disabled' && index === 1,
      getAttribute: () => null,
      focus: () => focused.push(index),
      click: () => clicked.push(index),
    }));
    const container = { querySelectorAll: () => items };
    const event = {
      key: 'ArrowRight',
      currentTarget: container,
      preventDefault: () => {},
    };
    const host = globalThis as { document?: unknown };
    const originalDocument = host.document;
    host.document = { activeElement: items[0] };
    try {
      expect(
        handleRovingKeyDown(
          event as unknown as Parameters<typeof handleRovingKeyDown>[0],
          '[role="tab"]',
        ),
      ).toBe(true);
    } finally {
      host.document = originalDocument;
    }
    // Item 1 is disabled, so focus lands on item 2 with the sole tab stop.
    expect(focused).toEqual([2]);
    expect(clicked).toEqual([2]);
    expect(items.map((item) => item.tabIndex)).toEqual([-1, -1, 0]);
  });
});

describe('keyboard tab move (UX §8 drag alternative)', () => {
  test('clamps at both ends', () => {
    expect(nextTabIndex(1, -1, 3)).toBe(0);
    expect(nextTabIndex(0, -1, 3)).toBe(0);
    expect(nextTabIndex(1, 1, 3)).toBe(2);
    expect(nextTabIndex(2, 1, 3)).toBe(2);
  });
});

describe('focus ring + zoom/text-spacing CSS (UX §8)', () => {
  test('ring covers role controls and editable variants, focus scrolls clear', () => {
    const sheet = parseCss(read('packages/client/src/focus-ring.css'));
    const ringRules = sheet.rules.filter(
      (rule) =>
        rule.declarations['box-shadow'] ===
        '0 0 0 var(--ring-width) color-mix(in oklab, var(--ring) 50%, transparent)',
    );
    const covered = ringRules.map((rule) => rule.selector).join(' ');
    // Editable variants are fields: rounded shadow ring.
    for (const selector of ['[contenteditable=""]', '[contenteditable="plaintext-only"]']) {
      expect(covered).toContain(selector);
    }
    // Role controls take the outline ring rule.
    const outlineCovered = sheet.rules
      .filter((rule) => rule.declarations.outline === 'var(--ring-width) solid var(--ring)')
      .map((rule) => rule.selector)
      .join(' ');
    for (const selector of [
      '[role="menuitem"]',
      '[role="option"]',
      '[role="treeitem"]',
      '[role="switch"]',
      '[role="slider"]',
    ]) {
      expect(outlineCovered).toContain(selector);
    }
    expect(sheet.values('scroll-margin')).toEqual(['8px']);
  });

  test('text-size-adjust and label wrapping tolerate zoom/spacing overrides', () => {
    const sheet = parseCss(read('packages/client/src/text-flow.css'));
    expect(sheet.declaration('html', 'text-size-adjust')).toBe('100%');
    expect(sheet.declarationWhere('label', 'overflow-wrap')).toBe('anywhere');
    expect(sheet.contexts.has('@media (max-width: 40rem)')).toBe(true);
    expect(sheet.declaration('body', 'overflow-x')).toBe('hidden');
  });
});

describe('live regions + canvas alternatives (UX §8)', () => {
  test('sync, music and agent completion announce via sr-only live text', () => {
    expect(
      hasJsx('packages/client/src/components/SyncStatusElement.tsx', 'className="sr-only"'),
    ).toBe(true);
    expect(hasJsx('plugins/music/components/MusicStatusElement.tsx', 'role="status"')).toBe(true);
    const chat = structure('plugins/agent/components/agent/agent-view.tsx');
    expect(chat.calls).toContain("t('a11y.chatComplete')");
    expect(chat.jsxUsages.some((usage) => usage.includes('role="status"'))).toBe(true);
  });

  test('diagram, PDF, image and UV canvases expose text alternatives', () => {
    const diagram = structure('plugins/diagram/components/DiagramVisualEditor.tsx');
    expect(
      diagram.jsxUsages.some((usage) =>
        usage.includes('aria-describedby="diagram-canvas-summary"'),
      ),
    ).toBe(true);
    expect(diagram.calls).toContain("t('a11y.diagramSummary')");
    const pdf = structure('plugins/document/components/pdf/PdfPage.tsx');
    expect(pdf.jsxUsages.some((usage) => usage.includes('aria-hidden="true"'))).toBe(true);
    expect(pdf.calls).toContain("t('a11y.pdfPage')");
    expect(structure('plugins/image/components/ImagePanelCanvasSection.tsx').calls).toContain(
      "t('a11y.imageCanvas')",
    );
    const uv = structure('plugins/3d/components/blender/UvProperties.tsx');
    expect(uv.calls).toContain("t('a11y.uvCanvas')");
    expect(uv.stringLiterals).toContain('ArrowRight');
  });

  test('voice labels start with the visible text', () => {
    const source = structure('plugins/slide/components/slide/SlideParagraphSection.tsx');
    expect(
      source.jsxUsages.some((usage) => usage.includes('aria-label="Level: decrease list level"')),
    ).toBe(true);
    expect(
      source.jsxUsages.some((usage) => usage.includes('aria-label="Level: increase list level"')),
    ).toBe(true);
  });
});

describe('input labels (UX §8)', () => {
  test('previously unlabelled clusters now carry accessible names', () => {
    for (const [file, label] of [
      ['plugins/cad/components/cad/DocumentsSection.tsx', "aria-label={t('cadDocs.displayUnit')}"],
      [
        'plugins/document/components/document/DocumentSidebar.tsx',
        "aria-label={t('document.paper')}",
      ],
      [
        'packages/client/src/components/video/VideoPlaybackDepthSection.tsx',
        "aria-label={t('video.playbackDepth.loop')}",
      ],
      ['plugins/music/components/music/music-social-view.tsx', "aria-label={t('a11y.visibility')}"],
      ['plugins/image/components/image/OptionsSection.tsx', 'aria-label={field.label}'],
      ['packages/client/src/components/database/row-form-dialog.tsx', 'aria-label={column.name}'],
    ] as const)
      expect(hasJsx(file, label), file).toBe(true);
  });
});

describe('a11y i18n parity (EN/CS/SK)', () => {
  test('every a11y key exists in all three locales, exact key set', () => {
    const en = Object.keys(enPart16c.a11y).sort();
    expect(Object.keys(csPart16b.a11y).sort()).toEqual(en);
    expect(Object.keys(skPart16b.a11y).sort()).toEqual(en);
    expect(en).toEqual([
      'actionKind',
      'actionTrigger',
      'animationTier',
      'cameoShape',
      'chatComplete',
      'dateFormat',
      'diagramCanvas',
      'diagramSummary',
      'documentSidebarTabs',
      'exportFormat',
      'iconCategory',
      'imageCanvas',
      'linkKind',
      'linkTarget',
      'macroSteps',
      'matchRules',
      'moveTabLeft',
      'moveTabRight',
      'oleProgram',
      'pdfPage',
      'pdfSidebarTabs',
      'playlist',
      'ruleField',
      'seed',
      'seedKind',
      'selectTrack',
      'shareKind',
      'shareTrack',
      'smartArtCategory',
      'sortBy',
      'stockCategory',
      'symbolFont',
      'syncConflict',
      'syncOffline',
      'syncSaved',
      'syncing',
      'uvCanvas',
      'visibility',
    ]);
  });
});
