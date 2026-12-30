import { describe, expect, test } from 'bun:test';
import { adjacentDisplayZoneIndex } from '@/lib/window-manager/adjacent-display-zone-index';
import { adjacentWorkspaceId } from '@/lib/window-manager/adjacent-workspace-id';
import { applyStackingOp } from '@/lib/window-manager/apply-stacking-op';
import { canDeleteWorkspace } from '@/lib/window-manager/can-delete-workspace';
import { cascadeRects } from '@/lib/window-manager/cascade-rects';
import { centreRect } from '@/lib/window-manager/centre-rect';
import { clampAutoRaiseDelayMs } from '@/lib/window-manager/clamp-auto-raise-delay-ms';
import { clampWindowRect } from '@/lib/window-manager/clamp-window-rect';
import { computeTilingRects } from '@/lib/window-manager/compute-tiling-rects';
import { cycleDisplayZoneLayout } from '@/lib/window-manager/cycle-display-zone-layout';
import { cycleIndex } from '@/lib/window-manager/cycle-index';
import { cycleWindowFocusMode } from '@/lib/window-manager/cycle-window-focus-mode';
import { decideHoverFocus } from '@/lib/window-manager/decide-hover-focus';
import { defaultWindowsMeta } from '@/lib/window-manager/default-windows-meta';
import { directionalNeighbor } from '@/lib/window-manager/directional-neighbor';
import { displayZoneIndexAtPoint } from '@/lib/window-manager/display-zone-index-at-point';
import { displayZoneIndexForRect } from '@/lib/window-manager/display-zone-index-for-rect';
import { displayZoneRects } from '@/lib/window-manager/display-zone-rects';
import { duplicateWorkspaceSlot } from '@/lib/window-manager/duplicate-workspace-slot';
import { emptyFocusHistory } from '@/lib/window-manager/empty-focus-history';
import { floatingGridRects } from '@/lib/window-manager/floating-grid-rects';
import { interpretWindowModeKey } from '@/lib/window-manager/interpret-window-mode-key';
import { isDisplayZoneLayoutId } from '@/lib/window-manager/is-display-zone-layout-id';
import { isEmptyWorkspace } from '@/lib/window-manager/is-empty-workspace';
import { isWindowFocusMode } from '@/lib/window-manager/is-window-focus-mode';
import { MAX_LAYOUT_PRESETS } from '@/lib/window-manager/layout-presets';
import { matchWindowRule } from '@/lib/window-manager/match-window-rule';
import { moveRectToDisplayZone } from '@/lib/window-manager/move-rect-to-display-zone';
import { moveWindowRule } from '@/lib/window-manager/move-window-rule';
import { moveWorkspaceSlot } from '@/lib/window-manager/move-workspace-slot';
import { nextPresetName } from '@/lib/window-manager/next-preset-name';
import { nextWindowModeState } from '@/lib/window-manager/next-window-mode-state';
import { nextWorkspace } from '@/lib/window-manager/next-workspace';
import { normalizeStackingOrder } from '@/lib/window-manager/normalize-stacking-order';
import { normalizeWindowRule } from '@/lib/window-manager/normalize-window-rule';
import { normalizeWorkspaceName } from '@/lib/window-manager/normalize-workspace-name';
import { parseLayoutPresets } from '@/lib/window-manager/parse-layout-presets';
import { parseScratchpad } from '@/lib/window-manager/parse-scratchpad';
import { parseStackingOrder } from '@/lib/window-manager/parse-stacking-order';
import { parseWindowsMeta } from '@/lib/window-manager/parse-windows-meta';
import { pruneFocusHistory } from '@/lib/window-manager/prune-focus-history';
import { recordFocus } from '@/lib/window-manager/record-focus';
import { removeFromScratchpad } from '@/lib/window-manager/remove-from-scratchpad';
import { removeLayoutPreset } from '@/lib/window-manager/remove-layout-preset';
import { renameLayoutPreset } from '@/lib/window-manager/rename-layout-preset';
import { renameWorkspaceSlot } from '@/lib/window-manager/rename-workspace-slot';
import { replaceWindowRule } from '@/lib/window-manager/replace-window-rule';
import { scratchpadRect } from '@/lib/window-manager/scratchpad-rect';
import { scratchpadTogglePlan } from '@/lib/window-manager/scratchpad-toggle-plan';
import { sendToScratchpad } from '@/lib/window-manager/send-to-scratchpad';
import { setScratchpadShown } from '@/lib/window-manager/set-scratchpad-shown';
import { showDesktopPlan } from '@/lib/window-manager/show-desktop-plan';
import { snapRect } from '@/lib/window-manager/snap-rect';
import { snapZoneAtPoint } from '@/lib/window-manager/snap-zone-at-point';
import { STACKING_BASE_Z } from '@/lib/window-manager/stacking-order';
import { stackingPosition } from '@/lib/window-manager/stacking-position';
import { stackingZIndex } from '@/lib/window-manager/stacking-z-index';
import { stepFocusHistory } from '@/lib/window-manager/step-focus-history';
import { stickyPanelsToCarry } from '@/lib/window-manager/sticky-panels-to-carry';
import { tilingSplitTree } from '@/lib/window-manager/tiling-split-tree';
import { toggleStickyPanel } from '@/lib/window-manager/toggle-sticky-panel';
import { upsertLayoutPreset } from '@/lib/window-manager/upsert-layout-preset';
import { validateWindowRule } from '@/lib/window-manager/validate-window-rule';
import { WINDOW_MODE_COARSE_STEP, WINDOW_MODE_FINE_STEP } from '@/lib/window-manager/window-mode';

const area = { x: 0, y: 0, width: 1000, height: 800 };

describe('computeTilingRects', () => {
  test('columns split evenly with gaps', () => {
    const rects = computeTilingRects('columns', 2, area, 8);
    expect(rects).toEqual([
      { x: 0, y: 0, width: 496, height: 800 },
      { x: 504, y: 0, width: 496, height: 800 },
    ]);
  });
  test('grid 4 is 2x2, grid 5 last row shares', () => {
    const four = computeTilingRects('grid', 4, area);
    expect(four[3]).toEqual({ x: 500, y: 400, width: 500, height: 400 });
    const five = computeTilingRects('grid', 5, area);
    expect(five).toHaveLength(5);
    expect(five[4]).toEqual({ x: 500, y: 400, width: 500, height: 400 });
  });
  test('main-stack ratio and stack split', () => {
    const rects = computeTilingRects('main-stack', 3, area, 0, 0.6);
    expect(rects[0]!.width).toBe(600);
    expect(rects[1]).toEqual({ x: 600, y: 0, width: 400, height: 400 });
    expect(rects[2]!.y).toBe(400);
  });
  test('spiral halves alternating axes, last takes rest', () => {
    const rects = computeTilingRects('spiral', 3, area);
    expect(rects[0]!.width).toBe(500);
    expect(rects[1]).toEqual({ x: 500, y: 0, width: 500, height: 400 });
    expect(rects[2]).toEqual({ x: 500, y: 400, width: 500, height: 400 });
  });
  test('monocle gives every window the full area; zero is empty', () => {
    expect(computeTilingRects('monocle', 2, area)).toEqual([area, area]);
    expect(computeTilingRects('grid', 0, area)).toEqual([]);
  });
  test('main-bottom main on top, stack row below', () => {
    const rects = computeTilingRects('main-bottom', 3, area, 0, 0.6);
    expect(rects[0]).toEqual({ x: 0, y: 0, width: 1000, height: 480 });
    expect(rects[1]).toEqual({ x: 0, y: 480, width: 500, height: 320 });
    expect(rects[2]).toEqual({ x: 500, y: 480, width: 500, height: 320 });
    expect(tilingSplitTree('main-bottom', 3)).toEqual([
      {},
      { from: 0, direction: 'below' },
      { from: 1, direction: 'right' },
    ]);
  });
  test('center-main centres main, sides alternate left/right', () => {
    const rects = computeTilingRects('center-main', 5, area, 0, 0.5);
    expect(rects[0]).toEqual({ x: 250, y: 0, width: 500, height: 800 });
    expect(rects[1]).toEqual({ x: 0, y: 0, width: 250, height: 400 });
    expect(rects[2]).toEqual({ x: 750, y: 0, width: 250, height: 400 });
    expect(rects[3]).toEqual({ x: 0, y: 400, width: 250, height: 400 });
    expect(rects[4]).toEqual({ x: 750, y: 400, width: 250, height: 400 });
    expect(tilingSplitTree('center-main', 5)).toEqual([
      {},
      { from: 0, direction: 'left' },
      { from: 0, direction: 'right' },
      { from: 1, direction: 'below' },
      { from: 2, direction: 'below' },
    ]);
    // Two windows degrade to main-stack (no empty side column).
    expect(computeTilingRects('center-main', 2, area, 0, 0.5)[0]!.width).toBe(500);
  });
  test('bsp balances halves and tree mirrors rects', () => {
    const rects = computeTilingRects('bsp', 4, area);
    expect(rects).toEqual([
      { x: 0, y: 0, width: 500, height: 400 },
      { x: 0, y: 400, width: 500, height: 400 },
      { x: 500, y: 0, width: 500, height: 400 },
      { x: 500, y: 400, width: 500, height: 400 },
    ]);
    expect(tilingSplitTree('bsp', 4, area)).toEqual([
      {},
      { from: 0, direction: 'below' },
      { from: 0, direction: 'right' },
      { from: 2, direction: 'below' },
    ]);
    // Tall area splits vertically first; counts stay covered, no overlap.
    const tall = { x: 0, y: 0, width: 400, height: 1000 };
    const five = computeTilingRects('bsp', 5, tall, 8);
    expect(five).toHaveLength(5);
    expect(tilingSplitTree('bsp', 5, tall)[3]).toEqual({ from: 0, direction: 'below' });
    const areaSum = five.reduce((sum, rect) => sum + rect.width * rect.height, 0);
    expect(areaSum).toBeLessThan(tall.width * tall.height);
    expect(areaSum).toBeGreaterThan(tall.width * tall.height * 0.9);
  });
  test('split tree mirrors shapes', () => {
    expect(tilingSplitTree('main-stack', 3)).toEqual([
      {},
      { from: 0, direction: 'right' },
      { from: 1, direction: 'below' },
    ]);
    expect(tilingSplitTree('grid', 4)[2]).toEqual({ from: 0, direction: 'below' });
    expect(tilingSplitTree('monocle', 4)).toEqual([{}]);
  });
});

describe('snap', () => {
  test('halves, quarters, full', () => {
    expect(snapRect('left-half', area)).toEqual({ x: 0, y: 0, width: 500, height: 800 });
    expect(snapRect('bottom-right', area)).toEqual({ x: 500, y: 400, width: 500, height: 400 });
    expect(snapRect('full', area)).toEqual(area);
  });
  test('zone at point: edges, corners, centre null', () => {
    expect(snapZoneAtPoint(2, 400, area)).toBe('left-half');
    expect(snapZoneAtPoint(998, 2, area)).toBe('top-right');
    expect(snapZoneAtPoint(500, 2, area)).toBe('full');
    expect(snapZoneAtPoint(500, 400, area)).toBeNull();
  });
  test('clamp keeps rect inside with minimum size', () => {
    expect(clampWindowRect({ x: -50, y: 900, width: 100, height: 100 }, area)).toEqual({
      x: 0,
      y: 640,
      width: 240,
      height: 160,
    });
  });
});

describe('directionalNeighbor', () => {
  const rects = computeTilingRects('grid', 4, area);
  test('right/down from top-left, none left/up', () => {
    expect(directionalNeighbor(rects, 0, 'right')).toBe(1);
    expect(directionalNeighbor(rects, 0, 'down')).toBe(2);
    expect(directionalNeighbor(rects, 0, 'left')).toBe(-1);
    expect(directionalNeighbor(rects, 3, 'up')).toBe(1);
  });
});

describe('workspace model', () => {
  test('junk recovers to defaults', () => {
    expect(parseWindowsMeta(null)).toEqual(defaultWindowsMeta());
    expect(parseWindowsMeta({ workspaces: 'no' }).workspaces).toHaveLength(1);
  });
  test('round-trips valid meta, drops junk fields', () => {
    const meta = defaultWindowsMeta();
    meta.floatGeometry = { agent: { x: 1, y: 2, width: 300, height: 200 } };
    meta.minimized = [{ panelId: 'files', mode: 'floating', rect: null }];
    const parsed = parseWindowsMeta({ ...meta, floatGeometry: { ...meta.floatGeometry, bad: 3 } });
    expect(parsed.floatGeometry.agent!.width).toBe(300);
    expect(parsed.floatGeometry.bad).toBeUndefined();
    expect(parsed.minimized[0]!.panelId).toBe('files');
  });
  test('next workspace picks free number', () => {
    const meta = defaultWindowsMeta();
    expect(nextWorkspace(meta).id).toBe('ws-2');
  });
});

import { liveMinimap } from '@/lib/window-manager/live-minimap';
import { moveWindowRect } from '@/lib/window-manager/move-window-rect';
import { parseWindowRules } from '@/lib/window-manager/parse-window-rules';
import { resizeWindowRect } from '@/lib/window-manager/resize-window-rect';
import { upsertWindowRule } from '@/lib/window-manager/upsert-window-rule';
import { windowIndexAtPoint } from '@/lib/window-manager/window-index-at-point';
import { workspaceMinimap } from '@/lib/window-manager/workspace-minimap';

describe('window rules', () => {
  test('exact beats glob, longer literal beats shorter, ties keep order', () => {
    const rules = [
      { match: 'editor:*', mode: 'tiled' as const },
      { match: '*', mode: 'floating' as const },
      {
        match: 'editor:packages/client/src/*',
        mode: 'floating' as const,
        snapZone: 'right-half' as const,
      },
      { match: 'agent', mode: 'floating' as const },
    ];
    expect(matchWindowRule(rules, 'agent')?.mode).toBe('floating');
    expect(matchWindowRule(rules, 'editor:README.md')?.match).toBe('editor:*');
    expect(matchWindowRule(rules, 'editor:packages/client/src/App.tsx')?.snapZone).toBe(
      'right-half',
    );
    expect(matchWindowRule(rules, 'files')?.match).toBe('*');
    expect(matchWindowRule([], 'files')).toBeNull();
  });
  test('parse drops junk, upsert replaces by match', () => {
    const parsed = parseWindowRules([
      { match: 'agent', mode: 'floating', snapZone: 'nope', alwaysOnTop: true },
      { match: '', mode: 'floating' },
      { match: 'x', mode: 'sideways' },
      'junk',
    ]);
    expect(parsed).toEqual([{ match: 'agent', mode: 'floating', alwaysOnTop: true }]);
    const next = upsertWindowRule(parsed, { match: 'agent', mode: 'tiled' });
    expect(next).toEqual([{ match: 'agent', mode: 'tiled' }]);
  });
  test('meta round-trips rules + per-workspace tiling, legacy seeds slots', () => {
    const meta = defaultWindowsMeta();
    meta.rules = [{ match: 'browser:*', mode: 'floating', workspaceId: 'ws-2' }];
    meta.workspaces[0]!.tilingLayout = 'spiral';
    const parsed = parseWindowsMeta(JSON.parse(JSON.stringify(meta)));
    expect(parsed.rules[0]!.workspaceId).toBe('ws-2');
    expect(parsed.workspaces[0]!.tilingLayout).toBe('spiral');
    const legacy = parseWindowsMeta({
      tilingLayout: 'columns',
      workspaces: [{ id: 'ws-1', name: '1', blob: null, pendingPanels: [] }],
    });
    expect(legacy.workspaces[0]!.tilingLayout).toBe('columns');
    expect(nextWorkspace(parsed).tilingLayout).toBe(parsed.tilingLayout);
  });
});

describe('workspace minimap', () => {
  test('grid splits proportionally, floating + edge included, junk empty', () => {
    const layout = {
      grid: {
        width: 1000,
        height: 800,
        orientation: 'HORIZONTAL',
        root: {
          type: 'branch',
          data: [
            { type: 'leaf', size: 300, data: { views: ['files'] } },
            {
              type: 'branch',
              size: 700,
              data: [
                { type: 'leaf', size: 400, data: { views: ['agent'] } },
                { type: 'leaf', size: 400, data: { views: ['terminal'] } },
              ],
            },
          ],
        },
      },
      floatingGroups: [
        { data: { views: ['music'] }, position: { left: 500, top: 400, width: 250, height: 200 } },
      ],
      edgeGroups: { right: { group: { views: ['settings'] } } },
    };
    const windows = workspaceMinimap(layout);
    expect(windows.map((w) => w.panelIds[0])).toEqual([
      'files',
      'agent',
      'terminal',
      'music',
      'settings',
    ]);
    expect(windows[0]!.rect.width).toBeCloseTo(0.3);
    expect(windows[1]!.rect).toEqual({ x: 0.3, y: 0, width: 0.7, height: 0.5 });
    expect(windows[3]!.rect).toEqual({ x: 0.5, y: 0.5, width: 0.25, height: 0.25 });
    expect(workspaceMinimap(null)).toEqual([]);
    expect(workspaceMinimap({ grid: 'no' })).toEqual([]);
  });
  test('live minimap normalises and skips minimized', () => {
    const out = liveMinimap(
      [
        { panelIds: ['a'], mode: 'tiled', rect: { x: 100, y: 0, width: 400, height: 800 } },
        { panelIds: ['b'], mode: 'minimized', rect: { x: 0, y: 0, width: 10, height: 10 } },
      ],
      { x: 100, y: 0, width: 800, height: 800 },
    );
    expect(out).toEqual([
      { panelIds: ['a'], mode: 'tiled', rect: { x: 0, y: 0, width: 0.5, height: 1 } },
    ]);
  });
});

describe('floating keyboard geometry', () => {
  const rect = { x: 100, y: 100, width: 400, height: 300 };
  test('resize grows right/down, shrinks left/up, clamps on-screen', () => {
    expect(resizeWindowRect(rect, 'right', 48, area).width).toBe(448);
    expect(resizeWindowRect(rect, 'left', 48, area).width).toBe(352);
    expect(resizeWindowRect(rect, 'down', 48, area).height).toBe(348);
    expect(resizeWindowRect({ x: 900, y: 700, width: 400, height: 300 }, 'right', 48, area).x).toBe(
      552,
    );
  });
  test('move shifts and clamps; hit-test picks topmost', () => {
    expect(moveWindowRect(rect, 'right', 48, area).x).toBe(148);
    expect(moveWindowRect(rect, 'up', 48, area).y).toBe(52);
    expect(moveWindowRect({ ...rect, x: 0 }, 'left', 48, area).x).toBe(0);
    expect(windowIndexAtPoint([rect, { ...rect, x: 120 }], 150, 150)).toBe(1);
    expect(windowIndexAtPoint([rect], 10, 10)).toBe(-1);
  });
});

describe('window rules editor helpers', () => {
  const rules = [
    { match: 'editor:*', mode: 'floating' as const },
    { match: 'editor:packages/client/src/App.tsx', mode: 'tiled' as const },
  ];
  test('validate: required, duplicate, snap needs floating; editing self ok', () => {
    expect(validateWindowRule({ match: ' ', mode: 'floating' }, rules)).toEqual(['match-required']);
    expect(validateWindowRule({ match: 'editor:*', mode: 'tiled' }, rules)).toEqual([
      'match-duplicate',
    ]);
    expect(validateWindowRule({ match: 'editor:*', mode: 'floating' }, rules, 'editor:*')).toEqual(
      [],
    );
    expect(
      validateWindowRule({ match: 'music', mode: 'tiled', snapZone: 'left-half' }, rules),
    ).toEqual(['snap-requires-floating']);
  });
  test('normalize trims and drops snap for tiled; replace keeps position', () => {
    expect(normalizeWindowRule({ match: ' music ', mode: 'tiled', snapZone: 'full' })).toEqual({
      match: 'music',
      mode: 'tiled',
    });
    const next = replaceWindowRule(rules, 'editor:*', {
      match: 'browser:*',
      mode: 'floating',
      snapZone: 'right-half',
    });
    expect(next.map((r) => r.match)).toEqual(['browser:*', 'editor:packages/client/src/App.tsx']);
    expect(matchWindowRule(next, 'browser:1')?.snapZone).toBe('right-half');
  });
  test('move reorders within bounds only', () => {
    expect(moveWindowRule(rules, 'editor:packages/client/src/App.tsx', -1)[0]!.match).toBe(
      'editor:packages/client/src/App.tsx',
    );
    expect(moveWindowRule(rules, 'editor:*', -1)).toBe(rules);
    expect(moveWindowRule(rules, 'nope', 1)).toBe(rules);
  });
});

describe('workspace ops (slice 4)', () => {
  const slots = [
    { id: 'ws-1', name: '1', blob: {}, pendingPanels: [], tilingLayout: 'grid' as const },
    { id: 'ws-2', name: '2', blob: null, pendingPanels: [], tilingLayout: 'columns' as const },
    { id: 'ws-3', name: '3', blob: null, pendingPanels: ['music'], tilingLayout: 'grid' as const },
  ];
  test('rename normalizes, caps, refuses empty/unknown, keeps id', () => {
    expect(normalizeWorkspaceName('  Deep   work ')).toBe('Deep work');
    expect(normalizeWorkspaceName('   ')).toBeNull();
    expect(normalizeWorkspaceName('x'.repeat(60))).toHaveLength(40);
    const renamed = renameWorkspaceSlot(slots, 'ws-2', 'Research');
    expect(renamed?.[1]).toMatchObject({ id: 'ws-2', name: 'Research' });
    expect(renameWorkspaceSlot(slots, 'ws-2', ' ')).toBeNull();
    expect(renameWorkspaceSlot(slots, 'nope', 'X')).toBeNull();
  });
  test('reorder swaps within bounds only', () => {
    expect(moveWorkspaceSlot(slots, 'ws-2', -1)?.map((s) => s.id)).toEqual([
      'ws-2',
      'ws-1',
      'ws-3',
    ]);
    expect(moveWorkspaceSlot(slots, 'ws-1', -1)).toBeNull();
    expect(moveWorkspaceSlot(slots, 'ws-3', 1)).toBeNull();
  });
  test('adjacent wraps; single workspace has no neighbour', () => {
    expect(adjacentWorkspaceId(slots, 'ws-3', 1)).toBe('ws-1');
    expect(adjacentWorkspaceId(slots, 'ws-1', -1)).toBe('ws-3');
    expect(adjacentWorkspaceId([slots[0]!], 'ws-1', 1)).toBeNull();
  });
  test('delete guard: not last, not active; empty detection', () => {
    expect(canDeleteWorkspace(slots, 'ws-1', 'ws-2')).toBe(true);
    expect(canDeleteWorkspace(slots, 'ws-1', 'ws-1')).toBe(false);
    expect(canDeleteWorkspace([slots[0]!], 'ws-1', 'ws-1')).toBe(false);
    expect(isEmptyWorkspace(slots[1]!)).toBe(true);
    expect(isEmptyWorkspace(slots[2]!)).toBe(false);
  });
});

describe('floating arrange (slice 4)', () => {
  const win = { x: 500, y: 400, width: 400, height: 300 };
  test('cascade offsets diagonally, keeps size, stays on-screen, wraps', () => {
    const rects = cascadeRects(
      Array.from({ length: 30 }, () => ({ ...win })),
      area,
    );
    expect(rects[0]).toEqual({ x: 24, y: 24, width: 400, height: 300 });
    expect(rects[1]).toEqual({ x: 56, y: 56, width: 400, height: 300 });
    for (const rect of rects) {
      expect(rect.x + rect.width).toBeLessThanOrEqual(area.width);
      expect(rect.y + rect.height).toBeLessThanOrEqual(area.height);
    }
    expect(new Set(rects.map((r) => r.x)).size).toBeLessThan(30);
  });
  test('cascade caps oversized windows to the area', () => {
    const rect = cascadeRects([{ x: 0, y: 0, width: 5000, height: 5000 }], area)[0]!;
    expect(rect.width).toBeLessThanOrEqual(area.width);
    expect(rect.height).toBeLessThanOrEqual(area.height);
  });
  test('centre keeps size and centres', () => {
    expect(centreRect(win, area)).toEqual({ x: 300, y: 250, width: 400, height: 300 });
  });
  test('cycle wraps both ways and handles no current', () => {
    expect(cycleIndex(3, 2, 1)).toBe(0);
    expect(cycleIndex(3, 0, -1)).toBe(2);
    expect(cycleIndex(3, -1, 1)).toBe(0);
    expect(cycleIndex(0, -1, 1)).toBe(-1);
  });
});

describe('desktop ops (slice 5)', () => {
  test('sticky toggle dedupes and carries only open panels', () => {
    expect(toggleStickyPanel(['a', 'a'], 'b')).toEqual(['a', 'b']);
    expect(toggleStickyPanel(['a', 'b'], 'a')).toEqual(['b']);
    expect(stickyPanelsToCarry(['a', 'b', 'a'], ['b', 'c'])).toEqual(['b']);
    expect(stickyPanelsToCarry([], ['a'])).toEqual([]);
  });
  test('show-desktop minimizes visible, then restores remembered still-minimized', () => {
    const first = showDesktopPlan(['a', 'b', 'a'], ['c'], []);
    expect(first).toEqual({ minimize: ['a', 'b'], restore: [], nextRestoreList: ['a', 'b'] });
    const second = showDesktopPlan([], ['a', 'c'], ['a', 'b']);
    expect(second).toEqual({ minimize: [], restore: ['a'], nextRestoreList: [] });
    expect(showDesktopPlan([], [], [])).toEqual({ minimize: [], restore: [], nextRestoreList: [] });
    // Visible windows again -> minimize wins over a stale restore list.
    expect(showDesktopPlan(['x'], ['a'], ['a']).minimize).toEqual(['x']);
  });
  test('duplicate workspace inserts copy after source with unused name', () => {
    const meta = defaultWindowsMeta();
    const slots = [
      ...meta.workspaces,
      { id: 'ws-2', name: '1 copy', blob: null, pendingPanels: [], tilingLayout: 'rows' as const },
    ];
    const next = duplicateWorkspaceSlot(slots, 'ws-1', 'ws-3', { any: true });
    expect(next?.map((slot) => slot.id)).toEqual(['ws-1', 'ws-3', 'ws-2']);
    expect(next![1]!.name).toBe('1 copy 2');
    expect(next![1]!.blob).toEqual({ any: true });
    expect(duplicateWorkspaceSlot(slots, 'nope', 'ws-9', null)).toBeNull();
    expect(duplicateWorkspaceSlot(slots, 'ws-1', 'ws-2', null)).toBeNull();
  });
  test('floating grid fills area near-square with gaps, junk-safe', () => {
    expect(floatingGridRects(0, area)).toEqual([]);
    const four = floatingGridRects(4, area, 8);
    expect(four[0]).toEqual({ x: 8, y: 8, width: 488, height: 388 });
    expect(four[3]!.x + four[3]!.width).toBeLessThanOrEqual(area.width);
    expect(four[3]!.y + four[3]!.height).toBeLessThanOrEqual(area.height);
    expect(floatingGridRects(1, area, 8)[0]!.width).toBe(984);
  });
  test('meta parses sticky/showDesktopRestore defensively', () => {
    const meta = parseWindowsMeta({ sticky: ['a', 'a', 3], showDesktopRestore: 'junk' });
    expect(meta.sticky).toEqual(['a']);
    expect(meta.showDesktopRestore).toEqual([]);
    expect(defaultWindowsMeta().sticky).toEqual([]);
  });
});

describe('scratchpad (slice 6)', () => {
  test('send dedupes, hides and moves to end; remove drops', () => {
    let entries = sendToScratchpad([], 'a', null);
    entries = sendToScratchpad(entries, 'b', { x: 1, y: 2, width: 300, height: 200 });
    entries = sendToScratchpad(setScratchpadShown(entries, 'a', true), 'a', null);
    expect(entries.map((entry) => entry.panelId)).toEqual(['b', 'a']);
    expect(entries.every((entry) => !entry.shown)).toBe(true);
    expect(removeFromScratchpad(entries, 'b').map((entry) => entry.panelId)).toEqual(['a']);
  });
  test('toggle shows longest-waiting, rotates, then hides shown', () => {
    const entries = sendToScratchpad(sendToScratchpad([], 'a', null), 'b', null);
    const show = scratchpadTogglePlan(entries);
    expect(show.show).toBe('a');
    expect(show.entries.map((entry) => entry.panelId)).toEqual(['b', 'a']);
    const hide = scratchpadTogglePlan(show.entries);
    expect(hide.hide).toEqual(['a']);
    expect(hide.entries.every((entry) => !entry.shown)).toBe(true);
    // Next show cycles to b.
    expect(scratchpadTogglePlan(hide.entries).show).toBe('b');
    expect(scratchpadTogglePlan([])).toEqual({ show: null, hide: [], entries: [] });
  });
  test('rect defaults centred 75%, stored clamps on-screen', () => {
    expect(scratchpadRect(null, area)).toEqual({ x: 125, y: 100, width: 750, height: 600 });
    const clamped = scratchpadRect({ x: 5000, y: -50, width: 400, height: 300 }, area);
    expect(clamped.x + clamped.width).toBeLessThanOrEqual(area.width);
    expect(clamped.y).toBeGreaterThanOrEqual(0);
  });
  test('parse drops junk/dupes; meta carries scratchpad', () => {
    const parsed = parseScratchpad([
      { panelId: 'a', rect: { x: 0, y: 0, width: 10, height: 10 }, shown: true },
      { panelId: 'a' },
      { panelId: 3 },
      'junk',
      { panelId: 'b', rect: 'junk' },
    ]);
    expect(parsed).toEqual([
      { panelId: 'a', rect: { x: 0, y: 0, width: 10, height: 10 }, shown: true },
      { panelId: 'b', rect: null, shown: false },
    ]);
    expect(parseScratchpad('junk')).toEqual([]);
    expect(parseWindowsMeta({ scratchpad: parsed }).scratchpad).toEqual(parsed);
    expect(defaultWindowsMeta().scratchpad).toEqual([]);
  });
});

describe('layout presets (slice 7)', () => {
  const blob = { layout: { grid: {} } };
  test('upsert appends, same name overwrites keeping id/position', () => {
    const one = upsertLayoutPreset([], 'Focus', blob, 'monocle');
    expect(one).toHaveLength(1);
    const two = upsertLayoutPreset(one ?? [], 'focus', { layout: {} }, 'grid');
    expect(two).toHaveLength(1);
    expect(two?.[0]).toMatchObject({ id: one![0]!.id, name: 'focus', tilingLayout: 'grid' });
    expect(upsertLayoutPreset([], '  ', blob, 'grid')).toBeNull();
    expect(upsertLayoutPreset([], 'X', null, 'grid')).toBeNull();
  });
  test('auto name skips taken, cap refuses new names only', () => {
    let presets = upsertLayoutPreset([], 'Layout 1', blob, 'grid') ?? [];
    expect(nextPresetName(presets)).toBe('Layout 2');
    for (let i = presets.length; i < MAX_LAYOUT_PRESETS; i++) {
      presets = upsertLayoutPreset(presets, `P${i}`, blob, 'grid') ?? presets;
    }
    expect(presets).toHaveLength(MAX_LAYOUT_PRESETS);
    expect(upsertLayoutPreset(presets, 'New', blob, 'grid')).toBeNull();
    expect(upsertLayoutPreset(presets, 'Layout 1', blob, 'rows')).toHaveLength(MAX_LAYOUT_PRESETS);
  });
  test('rename refuses empty/clash, remove drops', () => {
    const presets =
      upsertLayoutPreset(upsertLayoutPreset([], 'A', blob, 'grid') ?? [], 'B', blob, 'grid') ?? [];
    expect(renameLayoutPreset(presets, presets[0]!.id, 'b')).toBeNull();
    expect(renameLayoutPreset(presets, presets[0]!.id, ' ')).toBeNull();
    expect(renameLayoutPreset(presets, 'nope', 'C')).toBeNull();
    expect(renameLayoutPreset(presets, presets[0]!.id, 'C')![0]!.name).toBe('C');
    expect(removeLayoutPreset(presets, presets[0]!.id)).toHaveLength(1);
  });
  test('parse drops junk/dupes/blobless; meta carries presets', () => {
    const parsed = parseLayoutPresets([
      { id: 'preset-1', name: ' Focus ', blob, tilingLayout: 'spiral' },
      { id: 'preset-1', name: 'Dupe', blob },
      { id: 'preset-2', name: 'No blob' },
      { id: 3, name: 'Junk', blob },
      'junk',
      { id: 'preset-3', name: 'Bad layout', blob, tilingLayout: 'junk' },
    ]);
    expect(parsed).toEqual([
      { id: 'preset-1', name: 'Focus', blob, tilingLayout: 'spiral' },
      { id: 'preset-3', name: 'Bad layout', blob, tilingLayout: 'grid' },
    ]);
    expect(parseLayoutPresets('junk')).toEqual([]);
    expect(parseWindowsMeta({ presets: parsed }).presets).toEqual(parsed);
    expect(defaultWindowsMeta().presets).toEqual([]);
  });
});

describe('display zones (slice 8)', () => {
  const area = { x: 0, y: 0, width: 1200, height: 800 };
  test('layouts partition the area; single is gap-free full', () => {
    expect(displayZoneRects('single', area, 12)).toEqual([area]);
    expect(displayZoneRects('halves', area)).toEqual([
      { x: 0, y: 0, width: 600, height: 800 },
      { x: 600, y: 0, width: 600, height: 800 },
    ]);
    expect(displayZoneRects('thirds', area).map((zone) => zone.width)).toEqual([400, 400, 400]);
    expect(displayZoneRects('quadrants', area)).toHaveLength(4);
    expect(displayZoneRects('main-side', area)[0]!.width).toBe(744);
    const gapped = displayZoneRects('halves', area, 12);
    expect(gapped[1]!.x - (gapped[0]!.x + gapped[0]!.width)).toBe(12);
  });
  test('zone lookup by point/centre, nearest outside, adjacency wraps', () => {
    const zones = displayZoneRects('quadrants', area);
    expect(displayZoneIndexAtPoint(zones, 900, 100)).toBe(1);
    expect(displayZoneIndexAtPoint(zones, 900, 700)).toBe(3);
    expect(displayZoneIndexAtPoint(zones, 5000, 100)).toBe(1);
    expect(displayZoneIndexForRect(zones, { x: 100, y: 500, width: 200, height: 100 })).toBe(2);
    expect(adjacentDisplayZoneIndex(4, 3, 1)).toBe(0);
    expect(adjacentDisplayZoneIndex(4, 0, -1)).toBe(3);
    expect(adjacentDisplayZoneIndex(1, 0, 1)).toBe(-1);
    expect(adjacentDisplayZoneIndex(4, 99, 1)).toBe(1);
  });
  test('move preserves relative geometry; full-zone fills next zone', () => {
    const zones = displayZoneRects('halves', area);
    expect(moveRectToDisplayZone(zones[0]!, zones[0]!, zones[1]!)).toEqual(zones[1]!);
    const half = { x: 300, y: 200, width: 300, height: 400 };
    expect(moveRectToDisplayZone(half, zones[0]!, zones[1]!)).toEqual({
      x: 900,
      y: 200,
      width: 300,
      height: 400,
    });
    const oversized = { x: -50, y: 700, width: 900, height: 400 };
    const moved = moveRectToDisplayZone(oversized, zones[0]!, zones[1]!);
    expect(moved.x).toBeGreaterThanOrEqual(zones[1]!.x);
    expect(moved.x + moved.width).toBeLessThanOrEqual(zones[1]!.x + zones[1]!.width);
    expect(moved.y + moved.height).toBeLessThanOrEqual(zones[1]!.y + zones[1]!.height);
  });
  test('cycle + guard + meta parse junk to single', () => {
    expect(cycleDisplayZoneLayout('single')).toBe('halves');
    expect(cycleDisplayZoneLayout('single', -1)).toBe('main-side');
    expect(isDisplayZoneLayoutId('thirds')).toBe(true);
    expect(isDisplayZoneLayoutId('junk')).toBe(false);
    expect(parseWindowsMeta({ displayZones: 'quadrants' }).displayZones).toBe('quadrants');
    expect(parseWindowsMeta({ displayZones: 'junk' }).displayZones).toBe('single');
    expect(defaultWindowsMeta().displayZones).toBe('single');
  });
});

describe('focus policy + history (slice 9)', () => {
  test('hover decision per mode; drag never steals; strict clears', () => {
    const base = { hoveredPanelId: 'b', activePanelId: 'a' };
    expect(decideHoverFocus({ mode: 'click', ...base })).toEqual({ action: 'keep' });
    expect(decideHoverFocus({ mode: 'sloppy', ...base })).toEqual({
      action: 'focus',
      panelId: 'b',
    });
    expect(decideHoverFocus({ mode: 'sloppy', hoveredPanelId: 'a', activePanelId: 'a' })).toEqual({
      action: 'keep',
    });
    expect(decideHoverFocus({ mode: 'sloppy', hoveredPanelId: null, activePanelId: 'a' })).toEqual({
      action: 'keep',
    });
    expect(decideHoverFocus({ mode: 'strict', hoveredPanelId: null, activePanelId: 'a' })).toEqual({
      action: 'clear',
    });
    expect(decideHoverFocus({ mode: 'strict', hoveredPanelId: null, activePanelId: null })).toEqual(
      { action: 'keep' },
    );
    expect(decideHoverFocus({ mode: 'sloppy', ...base, dragging: true })).toEqual({
      action: 'keep',
    });
  });
  test('mode cycle/guard + autoraise clamp', () => {
    expect(cycleWindowFocusMode('click')).toBe('sloppy');
    expect(cycleWindowFocusMode('strict')).toBe('click');
    expect(isWindowFocusMode('sloppy')).toBe(true);
    expect(isWindowFocusMode('junk')).toBe(false);
    expect(clampAutoRaiseDelayMs(-5)).toBe(0);
    expect(clampAutoRaiseDelayMs(99999)).toBe(2000);
    expect(clampAutoRaiseDelayMs('junk')).toBe(250);
  });
  test('history record truncates forward, dedupes current, caps', () => {
    let history = emptyFocusHistory();
    for (const id of ['a', 'b', 'c', 'c']) history = recordFocus(history, id);
    expect(history).toEqual({ entries: ['a', 'b', 'c'], index: 2 });
    history = stepFocusHistory(history, -1, () => true).history;
    history = recordFocus(history, 'd');
    expect(history).toEqual({ entries: ['a', 'b', 'd'], index: 2 });
    for (let i = 0; i < 80; i++) history = recordFocus(history, `p${i}`);
    expect(history.entries.length).toBe(50);
  });
  test('step skips closed panels; prune keeps cursor entry', () => {
    let history = emptyFocusHistory();
    for (const id of ['a', 'gone', 'c']) history = recordFocus(history, id);
    const back = stepFocusHistory(history, -1, (id) => id !== 'gone');
    expect(back.panelId).toBe('a');
    expect(stepFocusHistory(back.history, -1, () => true).panelId).toBeNull();
    const pruned = pruneFocusHistory(history, (id) => id !== 'gone');
    expect(pruned).toEqual({ entries: ['a', 'c'], index: 1 });
  });
});

describe('modal move/resize mode (slice 10)', () => {
  const move = { kind: 'move' as const, panelId: 'a' };
  test('arrows and hjkl nudge, shift is coarse', () => {
    expect(interpretWindowModeKey(move, 'ArrowLeft')).toEqual({
      action: 'nudge',
      direction: 'left',
      step: WINDOW_MODE_FINE_STEP,
    });
    expect(interpretWindowModeKey(move, 'J', true)).toEqual({
      action: 'nudge',
      direction: 'down',
      step: WINDOW_MODE_COARSE_STEP,
    });
    expect(interpretWindowModeKey(move, 'k')).toEqual({
      action: 'nudge',
      direction: 'up',
      step: WINDOW_MODE_FINE_STEP,
    });
  });
  test('enter/escape exit, tab switches kind, junk swallowed, modifiers pass', () => {
    expect(interpretWindowModeKey(move, 'Enter')).toEqual({ action: 'exit' });
    expect(interpretWindowModeKey(move, 'Escape')).toEqual({ action: 'exit' });
    expect(interpretWindowModeKey(move, 'Tab')).toEqual({
      action: 'switch-kind',
      kind: 'resize',
    });
    expect(interpretWindowModeKey({ kind: 'resize', panelId: 'a' }, 'Tab')).toEqual({
      action: 'switch-kind',
      kind: 'move',
    });
    expect(interpretWindowModeKey(move, 'x')).toEqual({ action: 'swallow' });
    expect(interpretWindowModeKey(move, 'Shift', true)).toEqual({ action: 'pass' });
  });
  test('same kind+panel toggles off, other kind/panel switches', () => {
    expect(nextWindowModeState(move, 'move', 'a')).toBeNull();
    expect(nextWindowModeState(move, 'resize', 'a')).toEqual({ kind: 'resize', panelId: 'a' });
    expect(nextWindowModeState(move, 'move', 'b')).toEqual({ kind: 'move', panelId: 'b' });
    expect(nextWindowModeState(null, 'move', 'a')).toEqual(move);
  });
});

describe('floating stacking order (slice 11)', () => {
  test('parse dedupes junk, normalize prunes stale and appends new on top', () => {
    expect(parseStackingOrder(['a', 'a', 3, '', 'b'])).toEqual(['a', 'b']);
    expect(parseStackingOrder('junk')).toEqual([]);
    expect(normalizeStackingOrder(['b', 'gone', 'a'], ['a', 'b', 'c'])).toEqual(['b', 'a', 'c']);
    expect(normalizeStackingOrder([], ['x', 'y'])).toEqual(['x', 'y']);
  });
  test('raise/lower swap neighbours, front/back move to ends, edges no-op', () => {
    const order = ['a', 'b', 'c'];
    expect(applyStackingOp(order, 'a', 'raise')).toEqual(['b', 'a', 'c']);
    expect(applyStackingOp(order, 'c', 'lower')).toEqual(['a', 'c', 'b']);
    expect(applyStackingOp(order, 'a', 'front')).toEqual(['b', 'c', 'a']);
    expect(applyStackingOp(order, 'c', 'back')).toEqual(['c', 'a', 'b']);
    expect(applyStackingOp(order, 'c', 'raise')).toEqual(order);
    expect(applyStackingOp(order, 'a', 'lower')).toEqual(order);
    expect(order).toEqual(['a', 'b', 'c']); // input untouched
  });
  test('unknown window joins top on raise/front, bottom on lower/back', () => {
    expect(applyStackingOp(['a'], 'z', 'raise')).toEqual(['a', 'z']);
    expect(applyStackingOp(['a'], 'z', 'front')).toEqual(['a', 'z']);
    expect(applyStackingOp(['a'], 'z', 'lower')).toEqual(['z', 'a']);
    expect(applyStackingOp(['a'], 'z', 'back')).toEqual(['z', 'a']);
  });
  test('always-on-top band sits above every normal window, order kept inside', () => {
    const order = ['a', 'pin1', 'b', 'pin2'];
    const onTop = new Set(['pin1', 'pin2']);
    expect(stackingZIndex(order, 'a', onTop)).toBe(STACKING_BASE_Z);
    expect(stackingZIndex(order, 'b', onTop)).toBe(STACKING_BASE_Z + 1);
    expect(stackingZIndex(order, 'pin1', onTop)).toBe(STACKING_BASE_Z + 2);
    expect(stackingZIndex(order, 'pin2', onTop)).toBe(STACKING_BASE_Z + 3);
    expect(stackingZIndex(order, 'missing', onTop)).toBe(STACKING_BASE_Z);
    // Raising a normal window never crosses into the on-top band.
    const raised = applyStackingOp(order, 'b', 'front');
    expect(stackingZIndex(raised, 'b', onTop)).toBeLessThan(stackingZIndex(raised, 'pin1', onTop));
  });
  test('position readout is 1-based bottom to top', () => {
    expect(stackingPosition(['a', 'b', 'c'], 'b')).toEqual({ position: 2, count: 3 });
    expect(stackingPosition(['a'], 'z')).toBeNull();
  });
});
