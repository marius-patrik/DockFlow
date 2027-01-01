/**
 * First-use coach marks (UX phase 17, .agents/requirements/ux-phase17.md).
 * Anchors are shell-element ids every profile places as data, so no
 * profile gets a special case; a mark whose element is absent from
 * the current layout is skipped, not marked seen.
 */

export interface CoachMark {
  id: string;
  /** Shell element id to point at; null renders a centred card. */
  anchorElementId: string | null;
  titleKey: string;
  bodyKey: string;
}

export const COACH_MARKS: CoachMark[] = [
  {
    id: 'omnibar',
    anchorElementId: 'omnibar',
    titleKey: 'coachMark.omnibarTitle',
    bodyKey: 'coachMark.omnibarBody',
  },
  {
    id: 'global-toolbar',
    anchorElementId: 'toolbar-actions',
    titleKey: 'coachMark.toolbarTitle',
    bodyKey: 'coachMark.toolbarBody',
  },
  {
    id: 'pinned-placement',
    anchorElementId: 'pinned-list',
    titleKey: 'coachMark.pinnedTitle',
    bodyKey: 'coachMark.pinnedBody',
  },
  {
    id: 'context-menus',
    anchorElementId: null,
    titleKey: 'coachMark.contextTitle',
    bodyKey: 'coachMark.contextBody',
  },
];

export const COACH_MARK_IDS: string[] = COACH_MARKS.map((mark) => mark.id);

/** localStorage key holding the seen coach-mark ids (JSON array). */
export const COACH_MARK_STORAGE_KEY = 'dockflow-coach-marks-v1';
