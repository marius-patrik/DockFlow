import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { chromePlan } from '../../src/lib/responsive/chrome-plan';
import { emptyHintVariant } from '../../src/lib/responsive/empty-hint-variant';
import { resolveBreakpoint } from '../../src/lib/responsive/resolve-breakpoint';
import { shedStatusItems } from '../../src/lib/responsive/shed-status-items';

describe('resolveBreakpoint', () => {
  test('maps the design widths to their breakpoints', () => {
    expect(resolveBreakpoint(2560)).toBe('wide');
    expect(resolveBreakpoint(1280)).toBe('wide');
    expect(resolveBreakpoint(1279)).toBe('standard');
    expect(resolveBreakpoint(960)).toBe('standard');
    expect(resolveBreakpoint(959)).toBe('narrow');
    expect(resolveBreakpoint(640)).toBe('narrow');
    expect(resolveBreakpoint(480)).toBe('compact');
    expect(resolveBreakpoint(320)).toBe('compact');
  });
});

describe('chromePlan', () => {
  test('sidebar steps expanded to rail to overlay as width shrinks', () => {
    expect(chromePlan('wide').sidebar).toBe('expanded');
    expect(chromePlan('standard').sidebar).toBe('expanded');
    expect(chromePlan('narrow').sidebar).toBe('rail');
    expect(chromePlan('compact').sidebar).toBe('overlay');
  });

  test('statusbar sheds more and omnibar minimum shrinks with width', () => {
    expect(chromePlan('wide').statusbarShedLevel).toBe(0);
    expect(chromePlan('narrow').statusbarShedLevel).toBe(1);
    expect(chromePlan('compact').statusbarShedLevel).toBe(2);
    expect(chromePlan('compact').omnibarMinWidthPx).toBeLessThan(
      chromePlan('wide').omnibarMinWidthPx,
    );
    expect(chromePlan('compact').emptyHint).toBe('short');
  });
});

describe('shedStatusItems', () => {
  const items = [
    { id: 'git', priority: 10, widthPx: 120 },
    { id: 'sync', priority: 1, widthPx: 80, critical: true },
    { id: 'clock', priority: 2, widthPx: 60 },
    { id: 'zoom', priority: 5, widthPx: 60 },
  ];

  test('everything stays visible when it fits', () => {
    const result = shedStatusItems(items, 320);
    expect(result.visible.map((item) => item.id)).toEqual(['git', 'sync', 'clock', 'zoom']);
    expect(result.overflow).toEqual([]);
  });

  test('lowest priority sheds first and critical items always stay', () => {
    const result = shedStatusItems(items, 200);
    expect(result.visible.map((item) => item.id)).toEqual(['git', 'sync']);
    expect(result.overflow.map((item) => item.id)).toEqual(['clock', 'zoom']);
  });

  test('critical items remain even past the budget', () => {
    const result = shedStatusItems(items, 10);
    expect(result.visible.map((item) => item.id)).toEqual(['sync']);
  });
});

describe('emptyHintVariant', () => {
  test('workspace hint names the sidebar only while one is visible', () => {
    expect(emptyHintVariant({ surface: 'workspace', sidebarVisible: true, areaWidthPx: 800 })).toBe(
      'sidebar',
    );
    expect(
      emptyHintVariant({ surface: 'workspace', sidebarVisible: false, areaWidthPx: 800 }),
    ).toBe('palette');
  });

  test('edge hint offers drag only when the area is wide enough to aim at', () => {
    expect(emptyHintVariant({ surface: 'edge', sidebarVisible: true, areaWidthPx: 420 })).toBe(
      'drag',
    );
    expect(emptyHintVariant({ surface: 'edge', sidebarVisible: true, areaWidthPx: 220 })).toBe(
      'add-tab',
    );
  });
});

describe('omnibar minimum CSS sync (§11)', () => {
  // Registry<->CSS sync is mechanical: the wide default lives in the
  // generated theme defaults, narrower steps in ux-foundations.css
  // media queries at the breakpoint edges. Each must equal the plan.
  const generated = readFileSync('src/theme-defaults.generated.css', 'utf8');
  const foundations = readFileSync('src/ux-foundations.css', 'utf8');

  test('wide default equals the wide plan minimum', () => {
    const match = generated.match(/--omnibar-min-width:\s*(\d+)px/);
    expect(Number(match?.[1])).toBe(chromePlan('wide').omnibarMinWidthPx);
  });

  test('media steps equal the standard/narrow/compact plan minima', () => {
    const steps = [...foundations.matchAll(/--omnibar-min-width:\s*(?:min\()?(\d+)px/g)].map(
      (match) => Number(match[1]),
    );
    expect(steps).toEqual([
      chromePlan('standard').omnibarMinWidthPx,
      chromePlan('narrow').omnibarMinWidthPx,
      chromePlan('compact').omnibarMinWidthPx,
    ]);
  });
});
