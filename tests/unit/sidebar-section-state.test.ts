import { describe, expect, test } from 'bun:test';
import { resolveSidebarSectionState } from '../../src/lib/sidebar-section-state/resolve-sidebar-section-state';
import {
  SIDEBAR_SECTION_WORKSPACE_CAP,
  updateSidebarSectionState,
} from '../../src/lib/sidebar-section-state/update-sidebar-section-state';

describe('sidebar section memory', () => {
  test('expansion and scroll round-trip per workspace', () => {
    const state = updateSidebarSectionState(
      updateSidebarSectionState(undefined, 'repo:a', {
        expanded: { timeline: false },
        scroll: { files: 420 },
      }),
      'repo:b',
      { expanded: { outline: false }, scroll: { github: 96 } },
    );
    expect(resolveSidebarSectionState(state)).toEqual({
      'repo:a': { expanded: { timeline: false }, scroll: { files: 420 } },
      'repo:b': { expanded: { outline: false }, scroll: { github: 96 } },
    });
  });

  test('a later patch merges into the same workspace memory', () => {
    const state = updateSidebarSectionState(
      { 'repo:a': { expanded: { timeline: false }, scroll: { files: 420 } } },
      'repo:a',
      { expanded: { timeline: true }, scroll: { search: 12.6 } },
    );
    expect(state['repo:a']).toEqual({
      expanded: { timeline: true },
      scroll: { files: 420, search: 13 },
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
    ).toEqual({ 'repo:a': { expanded: { outline: true }, scroll: { git: 30 } } });
    expect(resolveSidebarSectionState(null)).toEqual({});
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
