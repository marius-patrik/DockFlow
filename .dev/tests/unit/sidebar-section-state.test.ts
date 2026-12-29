import { describe, expect, test } from 'bun:test';
import { moveSidebarSection } from '../../../packages/client/src/lib/sidebar-section-state/move-sidebar-section';
import { orderSidebarSections } from '../../../packages/client/src/lib/sidebar-section-state/order-sidebar-sections';
import { resolveSidebarSectionState } from '../../../packages/client/src/lib/sidebar-section-state/resolve-sidebar-section-state';
import {
  SIDEBAR_SECTION_WORKSPACE_CAP,
  updateSidebarSectionState,
} from '../../../packages/client/src/lib/sidebar-section-state/update-sidebar-section-state';

describe('sidebar section memory', () => {
  test('expansion and scroll round-trip per workspace', () => {
    const state = updateSidebarSectionState(
      updateSidebarSectionState(undefined, 'repo:a', {
        expanded: { timeline: false },
        scroll: { files: 420 },
      }),
      'repo:b',
      { expanded: { outline: false }, scroll: { github: 96 }, order: [] },
    );
    expect(resolveSidebarSectionState(state)).toEqual({
      'repo:a': { expanded: { timeline: false }, scroll: { files: 420 }, order: [] },
      'repo:b': { expanded: { outline: false }, scroll: { github: 96 }, order: [] },
    });
  });

  test('a later patch merges into the same workspace memory', () => {
    const state = updateSidebarSectionState(
      { 'repo:a': { expanded: { timeline: false }, scroll: { files: 420 }, order: [] } },
      'repo:a',
      { expanded: { timeline: true }, scroll: { search: 12.6 } },
    );
    expect(state['repo:a']).toEqual({
      expanded: { timeline: true },
      scroll: { files: 420, search: 13 },
      order: [],
    });
  });

  test('scrolling back to the top clears the remembered position', () => {
    const state = updateSidebarSectionState(
      { 'repo:a': { expanded: {}, scroll: { files: 420 } } },
      'repo:a',
      { scroll: { files: 0 } },
    );
    expect(state['repo:a']?.scroll).toEqual({});
  });

  test('malformed stored shapes resolve to the valid entries only', () => {
    expect(
      resolveSidebarSectionState({
        'repo:a': { expanded: { timeline: 'no', outline: true }, scroll: { files: -5, git: 30 } },
        'repo:b': 'junk',
        '': { expanded: { x: true } },
      }),
    ).toEqual({ 'repo:a': { expanded: { outline: true }, scroll: { git: 30 }, order: [] } });
    expect(resolveSidebarSectionState(null)).toEqual({});
  });

  test('section order round-trips per workspace and dedupes', () => {
    const state = updateSidebarSectionState(undefined, 'repo:a', {
      order: ['timeline', 'explorer', 'timeline', 'outline'],
    });
    expect(resolveSidebarSectionState(state)['repo:a']?.order).toEqual([
      'timeline',
      'explorer',
      'outline',
    ]);
    const patched = updateSidebarSectionState(state, 'repo:a', {
      expanded: { outline: false },
    });
    expect(patched['repo:a']?.order).toEqual(['timeline', 'explorer', 'outline']);
  });

  test('the cap prunes least recently touched workspaces, keeping the current', () => {
    let state = {};
    for (let index = 0; index < SIDEBAR_SECTION_WORKSPACE_CAP + 3; index += 1) {
      state = updateSidebarSectionState(state, `repo:${index}`, {
        expanded: { timeline: false },
      });
    }
    const ids = Object.keys(state);
    expect(ids).toHaveLength(SIDEBAR_SECTION_WORKSPACE_CAP);
    expect(ids.at(-1)).toBe(`repo:${SIDEBAR_SECTION_WORKSPACE_CAP + 2}`);
    expect(ids).not.toContain('repo:0');
  });
});

describe('sidebar section order', () => {
  const available = ['open-editors', 'explorer', 'outline', 'timeline'];

  test('remembered order wins, new sections keep default place', () => {
    expect(orderSidebarSections(available, ['timeline', 'explorer'])).toEqual([
      'timeline',
      'explorer',
      'open-editors',
      'outline',
    ]);
    expect(orderSidebarSections(available, undefined)).toEqual(available);
  });

  test('hidden sections drop out and return to their remembered place', () => {
    const remembered = ['timeline', 'outline', 'explorer', 'open-editors'];
    expect(orderSidebarSections(['explorer', 'timeline'], remembered)).toEqual([
      'timeline',
      'explorer',
    ]);
    expect(orderSidebarSections(available, remembered)).toEqual(remembered);
  });

  test('drop move takes the target place, shifting the rest', () => {
    expect(moveSidebarSection(available, 'timeline', 'open-editors')).toEqual([
      'timeline',
      'open-editors',
      'explorer',
      'outline',
    ]);
    expect(moveSidebarSection(available, 'open-editors', 'outline')).toEqual([
      'explorer',
      'outline',
      'open-editors',
      'timeline',
    ]);
  });

  test('keyboard move steps one place and clamps at the ends', () => {
    expect(moveSidebarSection(available, 'explorer', -1)).toEqual([
      'explorer',
      'open-editors',
      'outline',
      'timeline',
    ]);
    expect(moveSidebarSection(available, 'open-editors', -1)).toEqual(available);
    expect(moveSidebarSection(available, 'timeline', 1)).toEqual(available);
  });
});
