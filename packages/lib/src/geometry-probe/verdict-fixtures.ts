import type { ConstraintInput } from './measure-constraints';
import type { ProbeRect } from './probe-types';

/**
 * Verdict defects as geometry regression fixtures (#1867): each case
 * encodes the defect geometry (`before`, must fail) and the contract
 * geometry (`after`, must pass), so a screenshot verdict becomes a
 * measurement CI can re-run. Rect values are the audited defect
 * numbers, not live captures.
 */
export interface VerdictFixture {
  id: string;
  issue: string;
  before: ConstraintInput;
  after: ConstraintInput;
}

const rect = (id: string, left: number, top: number, right: number, bottom: number): ProbeRect => ({
  id,
  label: id,
  left,
  top,
  right,
  bottom,
});

export const VERDICT_FIXTURES: VerdictFixture[] = [
  {
    // Label wider than its card: min-content child, no shrink contract.
    id: 'kicad-label-clipped',
    issue: '#1844',
    before: {
      containers: [{ rect: rect('card', 0, 0, 200, 64), children: [rect('label', 8, 8, 212, 28)] }],
    },
    after: {
      containers: [{ rect: rect('card', 0, 0, 200, 64), children: [rect('label', 8, 8, 192, 28)] }],
    },
  },
  {
    // Tool rail narrower than its token-sized buttons once the
    // scrollbar gutter narrows the content box.
    id: 'image-rail-clipped',
    issue: '#1837',
    before: {
      containers: [
        { rect: rect('rail-content', 0, 0, 38, 400), children: [rect('tool', 2, 4, 46, 48)] },
      ],
    },
    after: {
      containers: [
        { rect: rect('rail-content', 0, 0, 48, 400), children: [rect('tool', 4, 4, 44, 48)] },
      ],
    },
  },
  {
    // Breadcrumb segments overlap instead of truncating.
    id: 'breadcrumb-overlap',
    issue: '#1826',
    before: {
      siblingGroups: [
        {
          id: 'breadcrumb',
          label: 'breadcrumb',
          elements: [rect('crumb-a', 0, 0, 80, 24), rect('crumb-b', 74, 0, 150, 24)],
        },
      ],
    },
    after: {
      siblingGroups: [
        {
          id: 'breadcrumb',
          label: 'breadcrumb',
          elements: [rect('crumb-a', 0, 0, 80, 24), rect('crumb-b', 84, 0, 150, 24)],
        },
      ],
    },
  },
  {
    // Panel squeezed to a strip: no minimum-size constraint.
    id: 'panel-squeezed-strip',
    issue: '#1842',
    before: { minSizes: [{ rect: rect('panel', 0, 0, 24, 600), minWidth: 180 }] },
    after: { minSizes: [{ rect: rect('panel', 0, 0, 180, 600), minWidth: 180 }] },
  },
  {
    // Tab below a usable minimum (the min-width token defaulted to 0).
    id: 'tab-cramped',
    issue: '#1827',
    before: { minSizes: [{ rect: rect('tab', 0, 0, 28, 32), minWidth: 48 }] },
    after: { minSizes: [{ rect: rect('tab', 0, 0, 48, 32), minWidth: 48 }] },
  },
  {
    // Rail button centred in the gutter-narrowed content box sits
    // gutter/2 off the visual centre when the scrollbar appears.
    id: 'rail-off-centre-scrollbar',
    issue: '#1744',
    before: {
      centred: [
        {
          rect: rect('rail-button', 3, 4, 35, 36),
          container: rect('rail', 0, 0, 48, 400),
          scrollbarGutter: 10,
        },
      ],
    },
    after: {
      centred: [
        {
          rect: rect('rail-button', 8, 4, 40, 36),
          container: rect('rail', 0, 0, 48, 400),
          scrollbarGutter: 10,
        },
      ],
    },
  },
  {
    // Switch travel as a function of thumb size only: correct at
    // stock ratios, asymmetric the moment a profile widens the
    // track (40px track, 16px thumb: end gap 9px vs start 1px).
    // Derived inset/travel keeps every gap at (18.4-16)/2 = 1.2px.
    id: 'switch-thumb-asymmetry',
    issue: '#1863',
    before: {
      controls: [
        {
          id: 'switch',
          label: 'switch',
          track: rect('track', 0, 0, 40, 18.4),
          thumbStart: rect('thumb-off', 1, 1.2, 17, 17.2),
          thumbEnd: rect('thumb-on', 15, 1.2, 31, 17.2),
        },
      ],
    },
    after: {
      controls: [
        {
          id: 'switch',
          label: 'switch',
          track: rect('track', 0, 0, 40, 18.4),
          thumbStart: rect('thumb-off', 1.2, 1.2, 17.2, 17.2),
          thumbEnd: rect('thumb-on', 22.8, 1.2, 38.8, 17.2),
        },
      ],
    },
  },
  {
    // Settings separator: FieldSet gap above, column space-y below,
    // so the line is not centred between sections.
    id: 'settings-separator-asymmetry',
    issue: '#1864',
    before: {
      separators: [{ id: 'settings', label: 'settings', gapBefore: 16, gapAfter: 32 }],
    },
    after: {
      separators: [{ id: 'settings', label: 'settings', gapBefore: 16, gapAfter: 16 }],
    },
  },
];
