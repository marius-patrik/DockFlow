/**
 * Image slice 36 (§51): retouching & repair verification catalogue
 * as data. Pure; shared by panel, server probes and unit tests.
 */

export type RetouchStatus = 'handled' | 'partial';
export interface RetouchCase {
  id: string;
  group: string;
  title: string;
  detail: string;
  status: RetouchStatus;
  procedure: string;
}

const probe = 'image.retouchProbe';
export const RETOUCH_CASES: RetouchCase[] = [
  {
    id: 'spot-healing',
    group: 'Healing',
    title: 'Spot Healing: proximity, texture, content-aware',
    detail:
      'Proximity match annulus mean, create-texture seeded noise matched to annulus mean/std, content-aware candidate scoring by border continuity. PatchMatch synthesis partial.',
    status: 'partial',
    procedure: probe,
  },
  {
    id: 'healing-brush',
    group: 'Healing',
    title: 'Healing Brush source, aligned, diffusion',
    detail:
      'Alt-click source with aligned vs fixed offset tracking across strokes; two-band diffusion keeps source texture over destination colour. Full Poisson solve partial.',
    status: 'partial',
    procedure: probe,
  },
  {
    id: 'patch-tool',
    group: 'Healing',
    title: 'Patch source/destination, transparent, adaptation',
    detail:
      'Source/destination direction, transparent texture-only mode, structure/colour adaptation weights blending patch texture with destination colour.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'content-aware-move',
    group: 'Content-aware',
    title: 'Content-Aware Move/Extend adaptation',
    detail:
      'Move fills the hole and places the selection; extend keeps the original and adapts the copy; structure/colour sliders weight the blend.',
    status: 'partial',
    procedure: probe,
  },
  {
    id: 'content-aware-fill',
    group: 'Content-aware',
    title: 'Content-Aware Fill sampling + fill settings',
    detail:
      'Sampling-area modes (rectangular/custom/object), colour adaptation, rotation/scale/mirror candidate transforms scored on the hole border, output targets.',
    status: 'partial',
    procedure: probe,
  },
  {
    id: 'clone-stamp',
    group: 'Clone',
    title: 'Clone Stamp aligned, sample modes, clone source',
    detail:
      'Aligned/non-aligned source mapping, sample current/current & below/all layers with ignore-adjustment, clone-source offset/scale/rotation/flip, overlay opacity/blend.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'red-eye',
    group: 'Repair',
    title: 'Red Eye pupil size + darken amount',
    detail:
      'Red-dominance pupil detection; pupil size and darken amount scale the correction toward the green/blue average.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'blur-sharpen-smudge',
    group: 'Tone tools',
    title: 'Blur / Sharpen / Smudge strength + protect detail',
    detail:
      'Strength-weighted blur, unsharp mask with protect-detail threshold, smudge carry with finger-painting foreground injection.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'dodge-burn',
    group: 'Tone tools',
    title: 'Dodge/Burn ranges, exposure, protect tones',
    detail:
      'Shadows/midtones/highlights range weights, exposure scaling, protect-tones saturation guard, airbrush build-up accumulation.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'sponge',
    group: 'Tone tools',
    title: 'Sponge saturate/desaturate + vibrance toggle',
    detail:
      'Flow-weighted saturation scaling; vibrance toggle weights muted colours more than already-saturated ones.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'dust-despeckle-noise',
    group: 'Repair',
    title: 'Dust & Scratches, Despeckle, Reduce Noise',
    detail:
      'Radius + threshold median for dust, edge-preserving despeckle, reduce-noise strength/detail blend toward the blurred estimate.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'sampling-output-targets',
    group: 'Sampling',
    title: 'Sample-all-layers, output targets, remove toggle',
    detail:
      'Sample-all-layers composite order with ignore-adjustment, output to current/new layer/duplicate validation, remove-after-each-stroke state. AI remove/generative is status-only (§17).',
    status: 'partial',
    procedure: 'image.retouchPreview',
  },
];

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function searchRetouchCases(query: string): RetouchCase[] {
  const needle = fold(query.trim());
  if (!needle) return RETOUCH_CASES;
  return RETOUCH_CASES.filter((entry) =>
    fold(`${entry.id} ${entry.group} ${entry.title} ${entry.detail}`).includes(needle),
  );
}

export function retouchSummary() {
  return {
    total: RETOUCH_CASES.length,
    handled: RETOUCH_CASES.filter((entry) => entry.status === 'handled').length,
    partial: RETOUCH_CASES.filter((entry) => entry.status === 'partial').length,
    groups: [...new Set(RETOUCH_CASES.map((entry) => entry.group))],
  };
}
