import type { SlideAnimationEntry } from '../slide-model';
import { rows } from './rows';

export type AnimationCategory = SlideAnimationEntry['category'];

export type AnimationTier = 'basic' | 'subtle' | 'moderate' | 'exciting';

export interface AnimationEffectInfo {
  id: string;
  label: string;
  category: AnimationCategory;
  tier: AnimationTier;
  /** OOXML presetID (best-effort beyond slice-2 set). */
  presetId: number;
  /** CSS motion template key. */
  motion: string;
  takesDirection: boolean;
}

export type Row = [string, string, AnimationTier, number, string, boolean?];

export const ENTRANCE: Row[] = [
  ['appear', 'Appear', 'basic', 1, 'appear'],
  ['fade', 'Fade', 'basic', 10, 'fade'],
  ['fly-in', 'Fly In', 'basic', 5, 'fly', true],
  ['float-in', 'Float In', 'basic', 51, 'float', true],
  ['split', 'Split', 'basic', 16, 'split', true],
  ['wipe', 'Wipe', 'basic', 22, 'wipe', true],
  ['shape', 'Shape', 'basic', 14, 'shape-clip', true],
  ['wheel', 'Wheel', 'basic', 21, 'wheel'],
  ['random-bars', 'Random Bars', 'basic', 12, 'bars', true],
  ['grow-turn', 'Grow & Turn', 'basic', 24, 'grow'],
  ['zoom', 'Zoom', 'basic', 23, 'zoom', true],
  ['swivel', 'Swivel', 'basic', 19, 'swivel'],
  ['bounce', 'Bounce', 'basic', 26, 'bounce'],
  ['peek-in', 'Peek In', 'subtle', 11, 'peek', true],
  ['plus', 'Plus', 'subtle', 52, 'shape-clip'],
  ['stretch', 'Stretch', 'subtle', 17, 'stretch', true],
  ['strips', 'Strips', 'subtle', 18, 'strips', true],
  ['wedge', 'Wedge', 'subtle', 53, 'wedge'],
  ['box', 'Box', 'moderate', 4, 'shape-clip', true],
  ['checkerboard', 'Checkerboard', 'moderate', 54, 'checker', true],
  ['circle', 'Circle', 'moderate', 55, 'shape-clip'],
  ['crawl-in', 'Crawl In', 'moderate', 56, 'fly', true],
  ['diamond', 'Diamond', 'moderate', 57, 'shape-clip'],
  ['dissolve-in', 'Dissolve In', 'moderate', 58, 'dissolve'],
  ['flash-once', 'Flash Once', 'moderate', 59, 'flash'],
  ['pinwheel', 'Pinwheel', 'moderate', 60, 'pinwheel'],
  ['rise-up', 'Rise Up', 'moderate', 61, 'rise'],
  ['spiral-in', 'Spiral In', 'moderate', 62, 'spiral'],
  ['basic-zoom', 'Basic Zoom', 'moderate', 63, 'zoom'],
  ['faded-zoom', 'Faded Zoom', 'moderate', 64, 'faded-zoom'],
  ['ascend', 'Ascend', 'moderate', 65, 'ascend'],
  ['center-revolve', 'Center Revolve', 'moderate', 66, 'revolve'],
  ['ease-in', 'Ease In', 'moderate', 67, 'float', true],
  ['faded-swivel', 'Faded Swivel', 'moderate', 68, 'swivel'],
  ['sling', 'Sling', 'exciting', 69, 'sling', true],
  ['thread', 'Thread', 'exciting', 70, 'thread'],
  ['unfold', 'Unfold', 'exciting', 71, 'unfold'],
  ['boomerang', 'Boomerang', 'exciting', 72, 'boomerang'],
  ['credits', 'Credits', 'exciting', 73, 'credits'],
  ['curve-up', 'Curve Up', 'exciting', 74, 'curve'],
  ['glide', 'Glide', 'exciting', 75, 'glide', true],
  ['movie-credits', 'Movie Credits', 'exciting', 76, 'credits'],
  ['waterfall', 'Waterfall', 'exciting', 77, 'waterfall'],
  ['wind', 'Wind', 'exciting', 78, 'wind', true],
  ['blinds', 'Blinds', 'moderate', 2, 'bars', true],
  ['comb', 'Comb', 'moderate', 79, 'strips', true],
  ['random', 'Random', 'exciting', 80, 'fade'],
];

export const EMPHASIS: Row[] = [
  ['pulse', 'Pulse', 'basic', 1, 'pulse'],
  ['color-pulse', 'Color Pulse', 'basic', 2, 'color'],
  ['teeter', 'Teeter', 'basic', 3, 'teeter'],
  ['grow-shrink', 'Grow/Shrink', 'basic', 4, 'grow'],
  ['spin', 'Spin', 'basic', 5, 'spin', true],
  ['transparency', 'Transparency', 'basic', 6, 'transparency'],
  ['object-color', 'Object Color', 'subtle', 7, 'color'],
  ['complement-color', 'Complement Color', 'subtle', 8, 'color'],
  ['line-color', 'Line Color', 'subtle', 9, 'color'],
  ['fill-color', 'Fill Color', 'subtle', 10, 'color'],
  ['darken', 'Darken', 'subtle', 11, 'darken'],
  ['desaturate', 'Desaturate', 'subtle', 12, 'desaturate'],
  ['lighten', 'Lighten', 'subtle', 13, 'lighten'],
  ['grow-with-color', 'Grow With Color', 'moderate', 14, 'grow'],
  ['vertical-grow', 'Vertical Grow', 'moderate', 15, 'stretch'],
  ['wave', 'Wave', 'moderate', 16, 'wave'],
  ['shimmer', 'Shimmer', 'moderate', 17, 'shimmer'],
  ['brush-on-color', 'Brush On Color', 'moderate', 18, 'brush', true],
  ['brush-on-underline', 'Brush On Underline', 'moderate', 19, 'brush', true],
  ['complementary-color-2', 'Complementary Color 2', 'moderate', 20, 'color'],
  ['contrasting-color', 'Contrasting Color', 'moderate', 21, 'color'],
  ['flash-once-emph', 'Flash Once', 'moderate', 22, 'flash'],
  ['flicker', 'Flicker', 'exciting', 23, 'flicker'],
  ['grow-shrink-horizontal', 'Grow/Shrink Horizontal', 'moderate', 24, 'stretch'],
  ['grow-shrink-vertical', 'Grow/Shrink Vertical', 'moderate', 25, 'stretch'],
  ['wave-variant', 'Wave (variant)', 'exciting', 26, 'wave'],
];

export const EXIT: Row[] = ENTRANCE.map(([id, label, tier, preset, motion, dir]) => {
  const exitId = id
    .replace('-in', '-out')
    .replace('appear', 'disappear')
    .replace('rise-up', 'sink-down')
    .replace('ascend', 'descend')
    .replace('ease-in', 'ease-out')
    .replace('unfold', 'fold')
    .replace('curve-up', 'curve-down')
    .replace('grow-turn', 'shrink-turn');
  const exitLabel = label
    .replace(' In', ' Out')
    .replace('Appear', 'Disappear')
    .replace('Rise Up', 'Sink Down')
    .replace('Ascend', 'Descend')
    .replace('Ease In', 'Ease Out')
    .replace('Unfold', 'Fold')
    .replace('Curve Up', 'Curve Down')
    .replace('Grow & Turn', 'Shrink & Turn');
  return [exitId, exitLabel, tier, preset, motion, dir] as Row;
});

export const PATHS: Row[] = [
  ['path-line-down', 'Lines: Down', 'basic', 1, 'path'],
  ['path-line-right', 'Lines: Right', 'basic', 2, 'path'],
  ['path-line-diagonal', 'Lines: Diagonal', 'basic', 3, 'path'],
  ['path-arc-down', 'Arcs: Down', 'basic', 4, 'path'],
  ['path-arc-left', 'Arcs: Left', 'basic', 5, 'path'],
  ['path-arc-right', 'Arcs: Right', 'basic', 6, 'path'],
  ['path-arc-up', 'Arcs: Up', 'basic', 7, 'path'],
  ['path-turn-down', 'Turns: Down', 'subtle', 8, 'path'],
  ['path-turn-right', 'Turns: Right', 'subtle', 9, 'path'],
  ['path-turn-up', 'Turns: Up', 'subtle', 10, 'path'],
  ['path-circle', 'Shapes: Circle', 'subtle', 11, 'path'],
  ['path-square', 'Shapes: Square', 'subtle', 12, 'path'],
  ['path-trapezoid', 'Shapes: Trapezoid', 'moderate', 13, 'path'],
  ['path-heart', 'Shapes: Heart', 'moderate', 14, 'path'],
  ['path-diamond', 'Shapes: Diamond', 'moderate', 15, 'path'],
  ['path-hexagon', 'Shapes: Hexagon', 'moderate', 16, 'path'],
  ['path-pentagon', 'Shapes: Pentagon', 'moderate', 17, 'path'],
  ['path-star', 'Shapes: Star', 'exciting', 18, 'path'],
  ['path-loop', 'Loops: Loop', 'exciting', 19, 'path'],
  ['path-figure-8', 'Loops: Figure 8', 'exciting', 20, 'path'],
  ['path-custom', 'Custom Path', 'basic', 0, 'path'],
];

export const ANIMATION_CATALOGUE: AnimationEffectInfo[] = [
  ...rows('entrance', ENTRANCE),
  ...rows('emphasis', EMPHASIS),
  ...rows('exit', EXIT),
  ...rows('path', PATHS),
];

export const ANIMATION_SOUNDS = [
  'none',
  'applause',
  'arrow',
  'bomb',
  'breeze',
  'camera',
  'cash-register',
  'chime',
  'click',
  'coin',
  'drum-roll',
  'explosion',
  'hammer',
  'laser',
  'phone',
  'siren',
  'typewriter',
  'whoosh',
];

export interface AnimationPaneRow {
  shapeId: string;
  shapeName: string;
  entry: SlideAnimationEntry;
  label: string;
  /** 0 = starts with slide, else click sequence number. */
  clickGroup: number;
}
