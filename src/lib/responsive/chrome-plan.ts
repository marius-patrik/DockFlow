import type { Breakpoint } from './resolve-breakpoint';

/**
 * What the chrome does at each breakpoint (UX checklist §11): the
 * sidebar steps expanded → rail → overlay, the statusbar sheds item
 * labels before items, the omnibar keeps a usable minimum, and
 * empty-state hints drop instructions that need room (drag targets,
 * sidebar references) when the chrome they name is not on screen.
 */

export interface ChromePlan {
  breakpoint: Breakpoint;
  /** How the primary sidebar presents at this width. */
  sidebar: 'expanded' | 'rail' | 'overlay';
  /** 0 = everything labelled, 1 = contributed labels shed, 2 = icons only. */
  statusbarShedLevel: 0 | 1 | 2;
  /** Smallest usable omnibar width (px); it never clips below this. */
  omnibarMinWidthPx: number;
  /** Empty-state hint verbosity: full instructions or the short form. */
  emptyHint: 'full' | 'short';
}

const PLANS: Record<Breakpoint, Omit<ChromePlan, 'breakpoint'>> = {
  wide: { sidebar: 'expanded', statusbarShedLevel: 0, omnibarMinWidthPx: 320, emptyHint: 'full' },
  standard: {
    sidebar: 'expanded',
    statusbarShedLevel: 0,
    omnibarMinWidthPx: 280,
    emptyHint: 'full',
  },
  narrow: { sidebar: 'rail', statusbarShedLevel: 1, omnibarMinWidthPx: 200, emptyHint: 'full' },
  compact: {
    sidebar: 'overlay',
    statusbarShedLevel: 2,
    omnibarMinWidthPx: 140,
    emptyHint: 'short',
  },
};

export function chromePlan(breakpoint: Breakpoint): ChromePlan {
  return { breakpoint, ...PLANS[breakpoint] };
}
