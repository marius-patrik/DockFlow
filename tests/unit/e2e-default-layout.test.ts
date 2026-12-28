import { describe, expect, test } from 'bun:test';
import { defaultLayoutVerdict } from '../../scripts/e2e-default-layout';

const good = {
  titlebarVisible: true,
  statusbarVisible: true,
  omnibarVisible: true,
  sidebarLabelBefore: 'Show sidebar',
  sidebarLabelAfterToggle: 'Hide sidebar',
  chevronPresent: true,
  sidebarLabelAfterChevron: 'Hide sidebar',
};

describe('default layout verdict', () => {
  test('a correct default layout passes every named aspect', () => {
    const verdict = defaultLayoutVerdict(good);
    expect(verdict.ok).toBe(true);
    expect(verdict.failed).toEqual([]);
    expect(verdict.passed).toEqual([
      'titlebar visible',
      'statusbar visible',
      'omnibar visible',
      'sidebar toggle labelled',
      'sidebar toggle flips state',
      'decorative chevron present',
      'chevron leaves sidebar state alone',
    ]);
  });

  test('an expanded-first layout passes when the toggle flips back', () => {
    const verdict = defaultLayoutVerdict({
      ...good,
      sidebarLabelBefore: 'Hide sidebar',
      sidebarLabelAfterToggle: 'Show sidebar',
      sidebarLabelAfterChevron: 'Show sidebar',
    });
    expect(verdict.ok).toBe(true);
  });

  test('each broken aspect is named in the failure list', () => {
    const verdict = defaultLayoutVerdict({
      titlebarVisible: false,
      statusbarVisible: true,
      omnibarVisible: false,
      sidebarLabelBefore: '',
      sidebarLabelAfterToggle: '',
      chevronPresent: false,
      sidebarLabelAfterChevron: 'Show sidebar',
    });
    expect(verdict.ok).toBe(false);
    expect(verdict.failed).toEqual([
      'titlebar visible',
      'omnibar visible',
      'sidebar toggle labelled',
      'sidebar toggle flips state',
      'decorative chevron present',
      'chevron leaves sidebar state alone',
    ]);
    expect(verdict.passed).toEqual(['statusbar visible']);
  });

  test('a chevron that collapses the sidebar fails by name', () => {
    const verdict = defaultLayoutVerdict({
      ...good,
      sidebarLabelAfterChevron: 'Show sidebar',
    });
    expect(verdict.ok).toBe(false);
    expect(verdict.failed).toEqual(['chevron leaves sidebar state alone']);
  });
});
