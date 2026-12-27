/**
 * Image slice 27 (§42): interactive surfaces & session verification —
 * catalogue as data. Pure rules in sibling modules; server pixel work
 * in src/server/image-interactive.ts.
 */

export interface InteractiveCase {
  id: string;
  group: string;
  title: string;
  detail: string;
  status: 'handled' | 'partial';
  procedure: string;
}

export const INTERACTIVE_CASES: InteractiveCase[] = [
  {
    id: 'variable-font-axes',
    group: 'Type',
    title: 'Variable font axes animate in preview',
    detail:
      'Axis values clamp to range, serialise as font-variation-settings, named instances interpolate, preview keyframes ease between values.',
    status: 'partial',
    procedure: 'interactiveProbe',
  },
  {
    id: 'colour-font-glyphs',
    group: 'Type',
    title: 'Colour font glyphs in type + glyphs panel',
    detail:
      'COLR-style glyph layer stack resolved against a palette; palette index 0xFFFF falls back to the foreground colour.',
    status: 'partial',
    procedure: 'interactiveProbe',
  },
  {
    id: 'mixer-brush',
    group: 'Painting',
    title: 'Mixer brush canvas load/clean, wet paint sample-all',
    detail:
      'Reservoir load/clean/load-after-stroke with wet/load/mix/flow: deposited paint mixes reservoir with canvas colour, reservoir picks canvas colour up as it depletes.',
    status: 'handled',
    procedure: 'mixerStroke',
  },
  {
    id: 'content-aware-sampling',
    group: 'Painting',
    title: 'Content-aware fill sampling brush + adaptation',
    detail:
      'Include/exclude strokes build a sampling weight mask; rotation/scale/mirror adaptation transform for the fill source.',
    status: 'handled',
    procedure: 'interactiveReport',
  },
  {
    id: 'brush-hud-live',
    group: 'Painting',
    title: 'Brush HUD drag resize/hardness, colour HUD',
    detail:
      'HUD geometry from §41 driven by drag deltas: horizontal resizes, vertical sets hardness, both clamp to tool ranges.',
    status: 'handled',
    procedure: 'interactiveProbe',
  },
  {
    id: 'co-edit-presence',
    group: 'Collaboration',
    title: 'Co-edit presence: selections, locks, follow mode',
    detail:
      'Remote selection outlines, layer lock indicators with owner and expiry, follow mode detaches on local edit and can rejoin.',
    status: 'partial',
    procedure: 'interactiveProbe',
  },
  {
    id: 'comment-filters',
    group: 'Collaboration',
    title: 'Resolved comments filter, @mention delivery',
    detail:
      'Comment pins filtered unresolved / mine / mentions with counts; pins move with layer transforms (§41).',
    status: 'handled',
    procedure: 'interactiveProbe',
  },
  {
    id: 'version-restore-compare',
    group: 'Collaboration',
    title: 'Version restore creates new version, visual diff',
    detail:
      'Restore plan appends a new version instead of rewriting history; compare summary diff from §41.',
    status: 'handled',
    procedure: 'interactiveProbe',
  },
  {
    id: 'screen-reader-announcements',
    group: 'Accessibility',
    title: 'Screen reader: tools, layers, sliders, dialogs',
    detail:
      'Announcement text generated for tool switch, layer navigation, slider values and dialog focus order in EN/CS/SK.',
    status: 'partial',
    procedure: 'interactiveReport',
  },
  {
    id: 'keyboard-only-task',
    group: 'Accessibility',
    title: 'Keyboard-only complete edit task',
    detail:
      'Open → select → adjust → export script validated: every step has a keyboard route, no pointer-only step.',
    status: 'handled',
    procedure: 'interactiveProbe',
  },
  {
    id: 'dialog-focus-order',
    group: 'Accessibility',
    title: 'Dialog focus trap, initial + return focus',
    detail: 'Focus order plan skips disabled/hidden controls, traps Tab, returns focus on close.',
    status: 'handled',
    procedure: 'interactiveProbe',
  },
  {
    id: 'autosave-export-session',
    group: 'Session',
    title: 'Autosave never blocks painting, background export',
    detail:
      'Debounced coalescing autosave queue: edits during a save queue exactly one follow-up; export job progress is monotonic with a completion toast.',
    status: 'handled',
    procedure: 'interactiveProbe',
  },
  {
    id: 'restart-recovery',
    group: 'Session',
    title: 'Server restart mid-session recovery',
    detail:
      'Journal replay in order after reconnect with capped exponential backoff; document recovered, client reconnects.',
    status: 'handled',
    procedure: 'interactiveProbe',
  },
  {
    id: 'progressive-tiles',
    group: 'Session',
    title: 'Cold open progressive tile render',
    detail:
      'Centre-out tile order from the viewport centre with mip-first passes, so the visible area sharpens first.',
    status: 'handled',
    procedure: 'interactiveProbe',
  },
];

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

export function searchInteractiveCases(query: string): InteractiveCase[] {
  const needle = fold(query.trim());
  if (!needle) return INTERACTIVE_CASES;
  return INTERACTIVE_CASES.filter((item) =>
    fold(`${item.group} ${item.title} ${item.detail}`).includes(needle),
  );
}

export function interactiveSummary() {
  return {
    cases: INTERACTIVE_CASES.length,
    handled: INTERACTIVE_CASES.filter((item) => item.status === 'handled').length,
    partial: INTERACTIVE_CASES.filter((item) => item.status === 'partial').length,
  };
}
