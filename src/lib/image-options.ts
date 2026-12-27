/**
 * Slice 16 pure logic: options bar & tool behaviour (§30) and dialogs &
 * workspaces detail (§31).
 *
 * §30: every tool's options bar is data — a catalogue of fields
 * (toggle/select/number/text/colour) with Photoshop defaults — so the
 * panel renders any tool's bar generically, options persist per tool
 * across documents/sessions, and reset restores defaults. Behaviour
 * maths that the options drive (selection operations, crop ratio +
 * straighten, brush pressure/smoothing/symmetry, align/distribute,
 * zoom fit/fill/print-size, slice dimensions) lives here as pure
 * functions shared by panel, server and agents (auto-MCP).
 *
 * §31: every dialog/workspace is catalogued with its fields, preview
 * behaviour, commit/cancel semantics and an honest available/status
 * flag (backed by a real procedure/panel surface vs stated status).
 * Dialog sessions are a pure state machine (open → edit → commit /
 * cancel / reset, dirty tracking); the Preset Manager operations
 * (load/append/replace/save/reset/rename/delete per type), the
 * Image Size live file-size estimate, and missing-fonts/links/
 * profile-mismatch batch resolution are pure engines.
 *
 * No profile special cases: this is the Image panel's Photoshop-shaped
 * surface inside the shell customisation layer, exactly like §22–§29.
 */

// ---------------------------------------------------------------- §30 types

export type OptionFieldKind = 'toggle' | 'select' | 'number' | 'text' | 'colour';

export interface ToolOptionField {
  key: string;
  label: string;
  kind: OptionFieldKind;
  default: boolean | number | string;
  /** select choices */
  options?: string[] | undefined;
  min?: number | undefined;
  max?: number | undefined;
  step?: number | undefined;
  unit?: string | undefined;
}

export interface ToolOptionsDef {
  tool: string;
  group: string;
  fields: ToolOptionField[];
  /** honest status note for tools whose workspace lives elsewhere */
  status?: string;
}

const t = (key: string, label: string, def = false): ToolOptionField => ({
  key,
  label,
  kind: 'toggle',
  default: def,
});
const sel = (key: string, label: string, options: string[], def?: string): ToolOptionField => ({
  key,
  label,
  kind: 'select',
  options,
  default: def ?? options[0],
});
const num = (
  key: string,
  label: string,
  def: number,
  min: number,
  max: number,
  unit?: string,
  step = 1,
): ToolOptionField => ({ key, label, kind: 'number', default: def, min, max, step, unit });
const txt = (key: string, label: string, def = ''): ToolOptionField => ({
  key,
  label,
  kind: 'text',
  default: def,
});
const col = (key: string, label: string, def: string): ToolOptionField => ({
  key,
  label,
  kind: 'colour',
  default: def,
});

const SELECTION_OPS = ['new', 'add', 'subtract', 'intersect'];
const selectionFields = (extra: ToolOptionField[] = []): ToolOptionField[] => [
  sel('operation', 'Selection operation', SELECTION_OPS),
  num('feather', 'Feather', 0, 0, 1000, 'px'),
  t('antiAlias', 'Anti-alias', true),
  ...extra,
];
const brushFields = (extra: ToolOptionField[] = []): ToolOptionField[] => [
  txt('preset', 'Brush preset', 'Soft Round'),
  num('size', 'Size', 30, 1, 5000, 'px'),
  num('hardness', 'Hardness', 0, 0, 100, '%'),
  num('opacity', 'Opacity', 100, 0, 100, '%'),
  num('flow', 'Flow', 100, 0, 100, '%'),
  num('smoothing', 'Smoothing', 10, 0, 100, '%'),
  num('angle', 'Angle', 0, -180, 180, '°'),
  sel('symmetry', 'Symmetry', ['none', 'vertical', 'horizontal', 'both', 'diagonal']),
  t('pressureSize', 'Pressure controls size'),
  t('pressureOpacity', 'Pressure controls opacity'),
  ...extra,
];
const sampleFields = (): ToolOptionField[] => [
  sel(
    'sampleSize',
    'Sample size',
    ['point', '3x3', '5x5', '11x11', '31x31', '51x51', '101x101'],
    '3x3',
  ),
  sel('sample', 'Sample', ['current-layer', 'current-and-below', 'all-layers'], 'all-layers'),
];

export const TOOL_OPTIONS_CATALOGUE: ToolOptionsDef[] = [
  {
    tool: 'Move',
    group: 'Move',
    fields: [
      sel('autoSelect', 'Auto-select', ['off', 'layer', 'group']),
      t('showTransformControls', 'Show transform controls'),
      sel('align', 'Align', ['none', 'top', 'middle', 'bottom', 'left', 'centre', 'right']),
      sel('distribute', 'Distribute', [
        'none',
        'top',
        'middle',
        'bottom',
        'left',
        'centre',
        'right',
      ]),
    ],
    status: '3D mode status: 3D workspace lives in the 3D Model panel',
  },
  {
    tool: 'Artboard',
    group: 'Move',
    fields: [t('autoNest', 'Auto-nest into/out of artboards', true)],
  },
  {
    tool: 'Rectangle Marquee',
    group: 'Selection',
    fields: selectionFields([
      sel('style', 'Style', ['normal', 'fixed-ratio', 'fixed-size']),
      num('width', 'Width', 0, 0, 300000, 'px'),
      num('height', 'Height', 0, 0, 300000, 'px'),
    ]),
  },
  { tool: 'Elliptical Marquee', group: 'Selection', fields: selectionFields() },
  { tool: 'Single Row Marquee', group: 'Selection', fields: selectionFields() },
  { tool: 'Single Column Marquee', group: 'Selection', fields: selectionFields() },
  {
    tool: 'Lasso',
    group: 'Selection',
    fields: selectionFields([num('frequency', 'Frequency', 57, 0, 100)]),
  },
  { tool: 'Polygonal Lasso', group: 'Selection', fields: selectionFields() },
  {
    tool: 'Magnetic Lasso',
    group: 'Selection',
    fields: selectionFields([
      num('width', 'Width', 10, 1, 256, 'px'),
      num('contrast', 'Contrast', 10, 1, 100, '%'),
      num('frequency', 'Frequency', 57, 0, 100),
    ]),
  },
  {
    tool: 'Object Selection',
    group: 'Selection',
    fields: selectionFields([
      sel('mode', 'Mode', ['rectangle', 'lasso']),
      t('objectFinder', 'Object finder', true),
      t('sampleAllLayers', 'Sample all layers'),
      t('hardEdge', 'Hard edge'),
    ]),
  },
  {
    tool: 'Quick Selection',
    group: 'Selection',
    fields: selectionFields([
      num('size', 'Brush size', 30, 1, 5000, 'px'),
      t('sampleAllLayers', 'Sample all layers'),
      t('enhanceEdge', 'Enhance edge', true),
    ]),
  },
  {
    tool: 'Magic Wand',
    group: 'Selection',
    fields: selectionFields([
      num('tolerance', 'Tolerance', 32, 0, 255),
      t('contiguous', 'Contiguous', true),
      t('sampleAllLayers', 'Sample all layers'),
    ]),
  },
  {
    tool: 'Crop',
    group: 'Crop',
    fields: [
      sel('ratioPreset', 'Ratio preset', [
        'unconstrained',
        'original-ratio',
        '1:1',
        '4:5',
        '5:7',
        '2:3',
        '4:3',
        '16:9',
        'custom',
      ]),
      num('width', 'Width', 0, 0, 300000, 'px'),
      num('height', 'Height', 0, 0, 300000, 'px'),
      num('resolution', 'Resolution', 72, 1, 2400, 'ppi'),
      num('straighten', 'Straighten angle', 0, -45, 45, '°', 0.1),
      sel('overlay', 'Overlay', [
        'rule-of-thirds',
        'grid',
        'diagonal',
        'triangle',
        'golden-ratio',
        'golden-spiral',
        'none',
      ]),
      t('deleteCroppedPixels', 'Delete cropped pixels', true),
      t('contentAware', 'Content-aware fill'),
      t('classicMode', 'Use classic mode'),
      num('shieldOpacity', 'Shield opacity', 75, 0, 100, '%'),
      col('shieldColour', 'Shield colour', '#000000'),
      t('autoCentrePreview', 'Auto-centre preview'),
      t('showCroppedArea', 'Show cropped area'),
    ],
  },
  {
    tool: 'Perspective Crop',
    group: 'Crop',
    fields: [num('resolution', 'Resolution', 72, 1, 2400, 'ppi')],
  },
  {
    tool: 'Slice',
    group: 'Crop',
    fields: [
      sel('style', 'Style', ['normal', 'fixed-ratio', 'fixed-size']),
      num('width', 'Width', 0, 0, 300000, 'px'),
      num('height', 'Height', 0, 0, 300000, 'px'),
    ],
  },
  { tool: 'Slice Select', group: 'Crop', fields: [t('showAutoSlices', 'Show auto slices', true)] },
  {
    tool: 'Frame',
    group: 'Frame',
    fields: [
      sel('frameType', 'Frame type', ['rectangular', 'elliptical']),
      num('strokeWidth', 'Stroke width', 0, 0, 100, 'px'),
      col('strokeColour', 'Stroke colour', '#000000'),
      col('fillColour', 'Fill colour', '#ffffff'),
    ],
  },
  {
    tool: 'Eyedropper',
    group: 'Measure',
    fields: [
      ...sampleFields(),
      t('showSamplingRing', 'Show sampling ring', true),
      sel('hud', 'HUD colour picker', ['hue-wheel', 'hue-strip', 'none']),
    ],
  },
  { tool: 'Colour Sampler', group: 'Measure', fields: sampleFields() },
  {
    tool: 'Ruler',
    group: 'Measure',
    fields: [
      t('useMeasurementScale', 'Use measurement scale'),
      txt('scale', 'Scale', '1 px = 1 px'),
    ],
  },
  {
    tool: 'Note',
    group: 'Measure',
    fields: [txt('author', 'Author'), col('colour', 'Colour', '#ffff88')],
  },
  {
    tool: 'Count',
    group: 'Measure',
    fields: [
      num('markerSize', 'Marker size', 8, 2, 64, 'px'),
      num('labelSize', 'Label size', 12, 6, 72, 'px'),
      col('colour', 'Colour', '#ff0000'),
    ],
  },
  {
    tool: 'Spot Healing Brush',
    group: 'Retouch',
    fields: brushFields([
      sel('type', 'Type', ['content-aware', 'create-texture', 'proximity-match']),
      t('sampleAllLayers', 'Sample all layers'),
    ]),
  },
  {
    tool: 'Healing Brush',
    group: 'Retouch',
    fields: brushFields([
      sel('mode', 'Mode', ['normal', 'replace']),
      sel('source', 'Source', ['sampled', 'pattern']),
      t('aligned', 'Aligned', true),
      sel('sample', 'Sample', ['current-layer', 'current-and-below', 'all-layers']),
      num('diffusion', 'Diffusion', 5, 1, 7),
    ]),
  },
  {
    tool: 'Patch',
    group: 'Retouch',
    fields: [
      sel('patch', 'Patch', ['normal', 'content-aware']),
      sel(
        'adaptation',
        'Adaptation',
        ['very-strict', 'strict', 'medium', 'loose', 'very-loose'],
        'medium',
      ),
      t('transparent', 'Transparent'),
      num('diffusion', 'Diffusion', 5, 1, 7),
    ],
  },
  {
    tool: 'Content-Aware Move',
    group: 'Retouch',
    fields: [
      sel('mode', 'Mode', ['move', 'extend']),
      sel('structure', 'Structure', ['1', '2', '3', '4', '5', '6', '7'], '4'),
      sel('colour', 'Colour', ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'], '0'),
      t('sampleAllLayers', 'Sample all layers'),
    ],
  },
  {
    tool: 'Red Eye',
    group: 'Retouch',
    fields: [
      num('pupilSize', 'Pupil size', 50, 1, 100, '%'),
      num('darkenAmount', 'Darken amount', 50, 0, 100, '%'),
    ],
  },
  {
    tool: 'Remove',
    group: 'Retouch',
    fields: brushFields([
      t('sampleAllLayers', 'Sample all layers'),
      t('removeAfterEachStroke', 'Remove after each stroke', true),
    ]),
  },
  {
    tool: 'Brush',
    group: 'Paint',
    fields: brushFields([num('roundness', 'Roundness', 100, 0, 100, '%')]),
  },
  { tool: 'Pencil', group: 'Paint', fields: brushFields([t('autoErase', 'Auto-erase')]) },
  {
    tool: 'Colour Replacement',
    group: 'Paint',
    fields: brushFields([
      sel('mode', 'Mode', ['hue', 'saturation', 'colour', 'luminosity'], 'colour'),
      sel('sampling', 'Sampling', ['continuous', 'once', 'background-swatch']),
      sel('limits', 'Limits', ['discontiguous', 'contiguous', 'find-edges'], 'contiguous'),
      num('tolerance', 'Tolerance', 30, 0, 100, '%'),
    ]),
  },
  {
    tool: 'Mixer Brush',
    group: 'Paint',
    fields: brushFields([
      t('loadAfterStroke', 'Load brush after each stroke', true),
      t('cleanAfterStroke', 'Clean brush after each stroke'),
      num('wet', 'Wet', 50, 0, 100, '%'),
      num('load', 'Load', 50, 0, 100, '%'),
      num('mix', 'Mix', 50, 0, 100, '%'),
      t('sampleAllLayers', 'Sample all layers'),
    ]),
  },
  {
    tool: 'Clone Stamp',
    group: 'Retouch',
    fields: brushFields([
      sel('mode', 'Mode', [
        'normal',
        'darken',
        'lighten',
        'hue',
        'saturation',
        'colour',
        'luminosity',
      ]),
      t('aligned', 'Aligned', true),
      sel('sample', 'Sample', ['current-layer', 'current-and-below', 'all-layers']),
      t('ignoreAdjustmentLayers', 'Ignore adjustment layers'),
    ]),
  },
  {
    tool: 'Pattern Stamp',
    group: 'Retouch',
    fields: brushFields([
      txt('pattern', 'Pattern', 'Default'),
      t('aligned', 'Aligned', true),
      t('impressionist', 'Impressionist'),
    ]),
  },
  { tool: 'History Brush', group: 'Paint', fields: brushFields() },
  {
    tool: 'Art History Brush',
    group: 'Paint',
    fields: brushFields([
      sel('style', 'Style', [
        'tight-short',
        'tight-medium',
        'tight-long',
        'loose-medium',
        'loose-long',
        'dab',
        'tight-curl',
        'tight-curl-long',
        'loose-curl',
        'loose-curl-long',
      ]),
      num('area', 'Area', 50, 3, 500, 'px'),
      num('tolerance', 'Tolerance', 0, 0, 100, '%'),
    ]),
  },
  {
    tool: 'Eraser',
    group: 'Paint',
    fields: brushFields([
      sel('mode', 'Mode', ['brush', 'pencil', 'block']),
      t('eraseToHistory', 'Erase to history'),
    ]),
  },
  {
    tool: 'Background Eraser',
    group: 'Paint',
    fields: brushFields([
      sel('sampling', 'Sampling', ['continuous', 'once', 'background-swatch']),
      sel('limits', 'Limits', ['discontiguous', 'contiguous', 'find-edges'], 'contiguous'),
      num('tolerance', 'Tolerance', 50, 0, 100, '%'),
      t('protectForeground', 'Protect foreground colour'),
    ]),
  },
  {
    tool: 'Magic Eraser',
    group: 'Paint',
    fields: [
      num('tolerance', 'Tolerance', 32, 0, 255),
      t('antiAlias', 'Anti-alias', true),
      t('contiguous', 'Contiguous', true),
      t('sampleAllLayers', 'Sample all layers'),
      num('opacity', 'Opacity', 100, 0, 100, '%'),
    ],
  },
  {
    tool: 'Gradient',
    group: 'Paint',
    fields: [
      txt('gradient', 'Gradient', 'Foreground to Background'),
      sel('type', 'Type', ['linear', 'radial', 'angle', 'reflected', 'diamond']),
      sel('mode', 'Mode', [
        'normal',
        'dissolve',
        'darken',
        'multiply',
        'screen',
        'overlay',
        'soft-light',
        'hard-light',
        'difference',
        'hue',
        'saturation',
        'colour',
        'luminosity',
      ]),
      num('opacity', 'Opacity', 100, 0, 100, '%'),
      t('reverse', 'Reverse'),
      t('dither', 'Dither', true),
      t('transparency', 'Transparency', true),
      sel('method', 'Method', ['perceptual', 'linear', 'classic', 'smooth']),
    ],
  },
  {
    tool: 'Paint Bucket',
    group: 'Paint',
    fields: [
      sel('fill', 'Fill', ['foreground', 'pattern']),
      sel('mode', 'Mode', [
        'normal',
        'dissolve',
        'darken',
        'multiply',
        'screen',
        'overlay',
        'soft-light',
        'hard-light',
        'difference',
        'hue',
        'saturation',
        'colour',
        'luminosity',
      ]),
      num('opacity', 'Opacity', 100, 0, 100, '%'),
      num('tolerance', 'Tolerance', 32, 0, 255),
      t('antiAlias', 'Anti-alias', true),
      t('contiguous', 'Contiguous', true),
      t('allLayers', 'All layers'),
    ],
  },
  {
    tool: 'Blur',
    group: 'Retouch',
    fields: brushFields([
      sel('mode', 'Mode', [
        'normal',
        'darken',
        'lighten',
        'hue',
        'saturation',
        'colour',
        'luminosity',
      ]),
      num('strength', 'Strength', 50, 0, 100, '%'),
      t('sampleAllLayers', 'Sample all layers'),
    ]),
  },
  {
    tool: 'Sharpen',
    group: 'Retouch',
    fields: brushFields([
      num('strength', 'Strength', 50, 0, 100, '%'),
      t('protectDetail', 'Protect detail', true),
    ]),
  },
  {
    tool: 'Smudge',
    group: 'Retouch',
    fields: brushFields([
      num('strength', 'Strength', 50, 0, 100, '%'),
      t('fingerPainting', 'Finger painting'),
      t('sampleAllLayers', 'Sample all layers'),
    ]),
  },
  {
    tool: 'Dodge',
    group: 'Retouch',
    fields: brushFields([
      sel('range', 'Range', ['shadows', 'midtones', 'highlights'], 'midtones'),
      num('exposure', 'Exposure', 50, 0, 100, '%'),
      t('protectTones', 'Protect tones', true),
    ]),
  },
  {
    tool: 'Burn',
    group: 'Retouch',
    fields: brushFields([
      sel('range', 'Range', ['shadows', 'midtones', 'highlights'], 'midtones'),
      num('exposure', 'Exposure', 50, 0, 100, '%'),
      t('protectTones', 'Protect tones', true),
    ]),
  },
  {
    tool: 'Sponge',
    group: 'Retouch',
    fields: brushFields([
      sel('mode', 'Mode', ['desaturate', 'saturate']),
      t('vibrance', 'Vibrance'),
    ]).map((f) => (f.key === 'flow' ? { ...f, default: 50 } : f)),
  },
  {
    tool: 'Pen',
    group: 'Path',
    fields: [
      sel('toolMode', 'Tool mode', ['shape', 'path', 'pixels'], 'path'),
      sel('pathOperation', 'Path operation', [
        'new-layer',
        'combine',
        'subtract',
        'intersect',
        'exclude',
      ]),
      col('fill', 'Fill', '#000000'),
      col('stroke', 'Stroke', '#000000'),
      num('strokeWidth', 'Stroke width', 1, 0, 100, 'px', 0.5),
      t('rubberBand', 'Rubber band'),
      t('autoAddDelete', 'Auto add/delete', true),
    ],
  },
  {
    tool: 'Freeform Pen',
    group: 'Path',
    fields: [
      sel('toolMode', 'Tool mode', ['shape', 'path'], 'path'),
      t('magnetic', 'Magnetic'),
      num('curveFit', 'Curve fit', 2, 0.5, 10, 'px', 0.5),
    ],
  },
  {
    tool: 'Curvature Pen',
    group: 'Path',
    fields: [sel('toolMode', 'Tool mode', ['shape', 'path'], 'path')],
  },
  { tool: 'Add Anchor Point', group: 'Path', fields: [] },
  { tool: 'Delete Anchor Point', group: 'Path', fields: [] },
  { tool: 'Convert Point', group: 'Path', fields: [] },
  {
    tool: 'Horizontal Type',
    group: 'Type',
    fields: [
      sel('orientation', 'Orientation', ['horizontal', 'vertical']),
      txt('font', 'Font', 'Inter'),
      txt('style', 'Style', 'Regular'),
      num('size', 'Size', 24, 1, 1296, 'pt'),
      sel(
        'antiAlias',
        'Anti-alias',
        ['none', 'sharp', 'crisp', 'strong', 'smooth', 'mac', 'mac-lcd'],
        'smooth',
      ),
      sel('alignment', 'Alignment', ['left', 'centre', 'right', 'justify']),
      col('colour', 'Colour', '#000000'),
      sel('warp', 'Warp', [
        'none',
        'arc',
        'arch',
        'bulge',
        'flag',
        'wave',
        'fish',
        'rise',
        'fisheye',
        'inflate',
        'squeeze',
        'twist',
      ]),
      t('characterPanel', 'Character panel'),
      t('paragraphPanel', 'Paragraph panel'),
    ],
  },
  {
    tool: 'Vertical Type',
    group: 'Type',
    fields: [
      sel('orientation', 'Orientation', ['vertical', 'horizontal']),
      txt('font', 'Font', 'Inter'),
      num('size', 'Size', 24, 1, 1296, 'pt'),
    ],
  },
  {
    tool: 'Horizontal Type Mask',
    group: 'Type',
    fields: [txt('font', 'Font', 'Inter'), num('size', 'Size', 24, 1, 1296, 'pt')],
  },
  {
    tool: 'Vertical Type Mask',
    group: 'Type',
    fields: [txt('font', 'Font', 'Inter'), num('size', 'Size', 24, 1, 1296, 'pt')],
  },
  {
    tool: 'Path Selection',
    group: 'Path',
    fields: [
      sel('select', 'Select', ['active-layers', 'all-layers']),
      t('showBoundingBox', 'Show bounding box', true),
      sel('pathOperation', 'Path operation', ['combine', 'subtract', 'intersect', 'exclude']),
      sel('alignment', 'Alignment', ['none', 'top', 'middle', 'bottom', 'left', 'centre', 'right']),
      sel('arrangement', 'Arrangement', [
        'bring-forward',
        'bring-to-front',
        'send-backward',
        'send-to-back',
      ]),
    ],
  },
  { tool: 'Direct Selection', group: 'Path', fields: [t('showBoundingBox', 'Show bounding box')] },
  {
    tool: 'Rectangle',
    group: 'Shape',
    fields: [
      sel('toolMode', 'Tool mode', ['shape', 'path', 'pixels'], 'shape'),
      col('fill', 'Fill', '#000000'),
      col('stroke', 'Stroke', '#000000'),
      num('strokeWidth', 'Stroke width', 1, 0, 100, 'px', 0.5),
      num('cornerRadius', 'Corner radius', 0, 0, 1000, 'px'),
    ],
  },
  {
    tool: 'Rounded Rectangle',
    group: 'Shape',
    fields: [
      num('cornerRadius', 'Corner radius', 10, 0, 1000, 'px'),
      col('fill', 'Fill', '#000000'),
    ],
  },
  {
    tool: 'Ellipse',
    group: 'Shape',
    fields: [
      col('fill', 'Fill', '#000000'),
      col('stroke', 'Stroke', '#000000'),
      num('strokeWidth', 'Stroke width', 1, 0, 100, 'px', 0.5),
    ],
  },
  {
    tool: 'Polygon',
    group: 'Shape',
    fields: [
      num('sides', 'Sides', 5, 3, 100),
      num('starRatio', 'Star ratio', 0, 0, 99, '%'),
      col('fill', 'Fill', '#000000'),
    ],
  },
  {
    tool: 'Line',
    group: 'Shape',
    fields: [
      num('weight', 'Weight', 1, 1, 1000, 'px'),
      t('arrowStart', 'Arrowhead start'),
      t('arrowEnd', 'Arrowhead end'),
    ],
  },
  {
    tool: 'Custom Shape',
    group: 'Shape',
    fields: [txt('shape', 'Shape', 'Default'), col('fill', 'Fill', '#000000')],
  },
  {
    tool: 'Hand',
    group: 'View',
    fields: [
      t('scrollAllWindows', 'Scroll all windows'),
      sel('zoom', 'Zoom', ['fit', 'fill', '100%', 'print-size']),
    ],
  },
  {
    tool: 'Rotate View',
    group: 'View',
    fields: [
      num('rotationAngle', 'Rotation angle', 0, -180, 180, '°', 0.1),
      t('rotateAllWindows', 'Rotate all windows'),
    ],
  },
  {
    tool: 'Zoom',
    group: 'View',
    fields: [
      t('scrubbyZoom', 'Scrubby zoom', true),
      t('resizeWindowsToFit', 'Resize windows to fit'),
      t('zoomAllWindows', 'Zoom all windows'),
      t('zoomClickedPointToCentre', 'Zoom clicked point to centre'),
      sel('zoom', 'Zoom', ['fit', 'fill', '100%', 'print-size']),
    ],
  },
  {
    tool: '3D Material Eyedropper',
    group: '3D',
    fields: [],
    status: '3D workspace lives in the 3D Model panel',
  },
  {
    tool: '3D Material Drop',
    group: '3D',
    fields: [],
    status: '3D workspace lives in the 3D Model panel',
  },
];

export type ToolOptionValues = Record<string, boolean | number | string>;
export type ToolOptionsState = Record<string, ToolOptionValues>;

export function toolOptionsDef(tool: string): ToolOptionsDef | null {
  return TOOL_OPTIONS_CATALOGUE.find((d) => d.tool === tool) ?? null;
}

export function defaultToolOptions(tool: string): ToolOptionValues {
  const def = toolOptionsDef(tool);
  if (!def) return {};
  return Object.fromEntries(def.fields.map((f) => [f.key, f.default]));
}

/** Clamp/validate one value against its field; junk falls back to default. */
export function normalizeOptionValue(
  field: ToolOptionField,
  value: unknown,
): boolean | number | string {
  switch (field.kind) {
    case 'toggle':
      return typeof value === 'boolean' ? value : field.default;
    case 'number': {
      const n = typeof value === 'number' && Number.isFinite(value) ? value : Number(field.default);
      return Math.min(field.max ?? n, Math.max(field.min ?? n, n));
    }
    case 'select':
      return typeof value === 'string' && field.options?.includes(value) ? value : field.default;
    case 'colour':
      return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value)
        ? value.toLowerCase()
        : field.default;
    default:
      return typeof value === 'string' ? value.slice(0, 200) : field.default;
  }
}

/** Whole-state junk repair: unknown tools/keys dropped, values clamped. */
export function normalizeToolOptionsState(raw: unknown): ToolOptionsState {
  const state: ToolOptionsState = {};
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  for (const def of TOOL_OPTIONS_CATALOGUE) {
    const values = (
      input[def.tool] && typeof input[def.tool] === 'object' ? input[def.tool] : {}
    ) as Record<string, unknown>;
    state[def.tool] = Object.fromEntries(
      def.fields.map((f) => [f.key, normalizeOptionValue(f, values[f.key])]),
    );
  }
  return state;
}

/** Only non-default values — the persisted form (options persist per tool). */
export function diffToolOptions(state: ToolOptionsState): ToolOptionsState {
  const diff: ToolOptionsState = {};
  for (const def of TOOL_OPTIONS_CATALOGUE) {
    const changed: ToolOptionValues = {};
    for (const f of def.fields) {
      const v = state[def.tool]?.[f.key];
      if (v !== undefined && v !== f.default) changed[f.key] = v;
    }
    if (Object.keys(changed).length) diff[def.tool] = changed;
  }
  return diff;
}

export function resetToolOptions(state: ToolOptionsState, tool?: string): ToolOptionsState {
  const next = normalizeToolOptionsState(state);
  if (tool) {
    if (toolOptionsDef(tool)) next[tool] = defaultToolOptions(tool);
    return next;
  }
  return normalizeToolOptionsState(null);
}

export function searchToolOptions(query: string): ToolOptionsDef[] {
  const q = query.trim().toLowerCase();
  if (!q) return TOOL_OPTIONS_CATALOGUE;
  return TOOL_OPTIONS_CATALOGUE.filter(
    (d) =>
      d.tool.toLowerCase().includes(q) ||
      d.group.toLowerCase().includes(q) ||
      d.fields.some((f) => f.label.toLowerCase().includes(q)),
  );
}

// ------------------------------------------------------- §30 behaviour maths

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Selection operation on coverage masks (0/1 per pixel). */
export function combineSelectionMask(
  current: ArrayLike<number>,
  next: ArrayLike<number>,
  operation: string,
): Uint8Array {
  const out = new Uint8Array(Math.max(current.length, next.length));
  for (let i = 0; i < out.length; i++) {
    const a = (current[i] ?? 0) > 0;
    const b = (next[i] ?? 0) > 0;
    out[i] =
      operation === 'add'
        ? a || b
          ? 1
          : 0
        : operation === 'subtract'
          ? a && !b
            ? 1
            : 0
          : operation === 'intersect'
            ? a && b
              ? 1
              : 0
            : b
              ? 1
              : 0;
  }
  return out;
}

export const CROP_RATIO_PRESETS: Record<string, number | null> = {
  unconstrained: null,
  'original-ratio': null,
  '1:1': 1,
  '4:5': 4 / 5,
  '5:7': 5 / 7,
  '2:3': 2 / 3,
  '4:3': 4 / 3,
  '16:9': 16 / 9,
  custom: null,
};

/** Largest centred crop rect of the chosen ratio inside the canvas. */
export function cropRectForRatio(
  canvas: { width: number; height: number },
  preset: string,
  custom?: { width: number; height: number },
): Rect {
  let ratio = CROP_RATIO_PRESETS[preset] ?? null;
  if (preset === 'original-ratio') ratio = canvas.width / canvas.height;
  if (preset === 'custom' && custom && custom.width > 0 && custom.height > 0)
    ratio = custom.width / custom.height;
  if (!ratio) return { x: 0, y: 0, width: canvas.width, height: canvas.height };
  const width = Math.min(canvas.width, Math.round(canvas.height * ratio));
  const height = Math.min(canvas.height, Math.round(width / ratio));
  return {
    x: Math.round((canvas.width - width) / 2),
    y: Math.round((canvas.height - height) / 2),
    width,
    height,
  };
}

/** Straighten: angle that levels a dragged horizon line, clamped ±45°. */
export function straightenAngle(
  from: { x: number; y: number },
  to: { x: number; y: number },
): number {
  const deg = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
  const levelled = deg > 90 ? deg - 180 : deg < -90 ? deg + 180 : deg;
  return Math.max(-45, Math.min(45, -levelled));
}

/** Brush dynamics: pressure (0–1) → effective size/opacity. */
export function brushDynamics(
  options: ToolOptionValues,
  pressure: number,
): { size: number; opacity: number } {
  const p = Math.max(0, Math.min(1, pressure));
  const size = Number(options.size ?? 30);
  const opacity = Number(options.opacity ?? 100);
  return {
    size: options.pressureSize ? Math.max(1, Math.round(size * p)) : size,
    opacity: options.pressureOpacity ? Math.round(opacity * p) : opacity,
  };
}

/** Smoothing: exponential pull of stroke points toward the previous point. */
export function smoothStrokePoints(
  points: { x: number; y: number }[],
  smoothingPercent: number,
): { x: number; y: number }[] {
  const k = Math.max(0, Math.min(100, smoothingPercent)) / 100;
  if (k === 0 || points.length < 2) return points.map((p) => ({ ...p }));
  const out = [{ ...points[0] }];
  for (let i = 1; i < points.length; i++) {
    const prev = out[i - 1];
    out.push({
      x: prev.x + (points[i].x - prev.x) * (1 - k),
      y: prev.y + (points[i].y - prev.y) * (1 - k),
    });
  }
  return out;
}

/** Symmetry: mirror a dab point across the canvas axes per the option. */
export function symmetryPoints(
  point: { x: number; y: number },
  canvas: { width: number; height: number },
  symmetry: string,
): { x: number; y: number }[] {
  const pts = [{ ...point }];
  const mx = { x: canvas.width - point.x, y: point.y };
  const my = { x: point.x, y: canvas.height - point.y };
  if (symmetry === 'vertical' || symmetry === 'both') pts.push(mx);
  if (symmetry === 'horizontal' || symmetry === 'both') pts.push(my);
  if (symmetry === 'both') pts.push({ x: mx.x, y: my.y });
  if (symmetry === 'diagonal') pts.push({ x: point.y, y: point.x });
  return pts;
}

/** Move tool align: new positions aligning rects to the selection bounds. */
export function alignRects(rects: Rect[], align: string): Rect[] {
  if (!rects.length || align === 'none') return rects.map((r) => ({ ...r }));
  const minX = Math.min(...rects.map((r) => r.x));
  const maxX = Math.max(...rects.map((r) => r.x + r.width));
  const minY = Math.min(...rects.map((r) => r.y));
  const maxY = Math.max(...rects.map((r) => r.y + r.height));
  return rects.map((r) => {
    const out = { ...r };
    if (align === 'left') out.x = minX;
    if (align === 'right') out.x = maxX - r.width;
    if (align === 'centre') out.x = Math.round((minX + maxX - r.width) / 2);
    if (align === 'top') out.y = minY;
    if (align === 'bottom') out.y = maxY - r.height;
    if (align === 'middle') out.y = Math.round((minY + maxY - r.height) / 2);
    return out;
  });
}

/** Move tool distribute: equal centre spacing along the chosen axis. */
export function distributeRects(rects: Rect[], distribute: string): Rect[] {
  if (rects.length < 3 || distribute === 'none') return rects.map((r) => ({ ...r }));
  const horizontal = ['left', 'centre', 'right'].includes(distribute);
  const centre = (r: Rect) => (horizontal ? r.x + r.width / 2 : r.y + r.height / 2);
  const order = rects.map((r, i) => ({ r, i })).sort((a, b) => centre(a.r) - centre(b.r));
  const first = centre(order[0].r);
  const last = centre(order[order.length - 1].r);
  const step = (last - first) / (order.length - 1);
  const out = rects.map((r) => ({ ...r }));
  order.forEach(({ r, i }, rank) => {
    const target = first + step * rank;
    if (horizontal) out[i].x = Math.round(target - r.width / 2);
    else out[i].y = Math.round(target - r.height / 2);
  });
  return out;
}

/** Zoom options: fit / fill / 100% / print size scale factors. */
export function zoomScale(
  mode: string,
  canvas: { width: number; height: number },
  viewport: { width: number; height: number },
  resolutionPpi = 72,
  screenPpi = 96,
): number {
  if (mode === '100%') return 1;
  if (mode === 'print-size') return screenPpi / Math.max(1, resolutionPpi);
  const sx = viewport.width / canvas.width;
  const sy = viewport.height / canvas.height;
  return mode === 'fill' ? Math.max(sx, sy) : Math.min(sx, sy);
}

/** Slice tool: fixed-size/ratio slice rect from a drag start point. */
export function sliceRect(
  start: { x: number; y: number },
  options: ToolOptionValues,
  canvas: { width: number; height: number },
): Rect {
  const w = Number(options.width ?? 0);
  const h = Number(options.height ?? 0);
  const width = options.style === 'fixed-size' && w > 0 ? w : canvas.width - start.x;
  const height =
    options.style === 'fixed-size' && h > 0
      ? h
      : options.style === 'fixed-ratio' && w > 0 && h > 0
        ? Math.round((width * h) / w)
        : canvas.height - start.y;
  return {
    x: Math.max(0, Math.min(start.x, canvas.width - 1)),
    y: Math.max(0, Math.min(start.y, canvas.height - 1)),
    width: Math.max(1, Math.min(width, canvas.width - start.x)),
    height: Math.max(1, Math.min(height, canvas.height - start.y)),
  };
}

// ---------------------------------------------------------------- §31 dialogs

export interface DialogDef {
  id: string;
  label: string;
  kind: 'dialog' | 'workspace';
  fields: string[];
  preview: 'live' | 'on-demand' | 'none';
  /** backed by a real procedure/panel surface vs stated status */
  available: boolean;
  status?: string | undefined;
}

const dlg = (
  id: string,
  label: string,
  fields: string[],
  preview: DialogDef['preview'] = 'live',
  available = true,
  status?: string,
): DialogDef => ({ id, label, kind: 'dialog', fields, preview, available, status });
const wsp = (
  id: string,
  label: string,
  fields: string[],
  available = true,
  status?: string,
): DialogDef => ({
  id,
  label,
  kind: 'workspace',
  fields,
  preview: 'live',
  available,
  status,
});

export const DIALOG_CATALOGUE: DialogDef[] = [
  dlg('image-size', 'Image Size', [
    'width',
    'height',
    'resolution',
    'resample',
    'fit-to',
    'file-size-estimate',
  ]),
  dlg('canvas-size', 'Canvas Size', ['width', 'height', 'anchor', 'relative', 'extension-colour']),
  dlg('new-document', 'New Document', [
    'presets',
    'width',
    'height',
    'resolution',
    'colour-mode',
    'bit-depth',
    'background',
  ]),
  dlg('open', 'Open', ['file', 'format', 'image-sequence']),
  dlg('fill', 'Fill', ['contents', 'pattern', 'mode', 'opacity', 'preserve-transparency']),
  dlg('stroke', 'Stroke', [
    'width',
    'colour',
    'location',
    'mode',
    'opacity',
    'preserve-transparency',
  ]),
  dlg('feather-selection', 'Feather Selection', ['radius']),
  dlg('modify-selection', 'Modify Selection', ['border', 'smooth', 'expand', 'contract', 'amount']),
  dlg('colour-picker', 'Colour Picker', [
    'hue',
    'saturation',
    'brightness',
    'rgb',
    'cmyk',
    'lab',
    'hex',
    'only-web-colours',
  ]),
  dlg('gradient-editor', 'Gradient Editor', [
    'stops',
    'midpoint',
    'smoothness',
    'gradient-type',
    'noise',
  ]),
  dlg('contour-editor', 'Contour Editor', ['points', 'corner']),
  dlg('preset-manager', 'Preset Manager', [
    'preset-type',
    'load',
    'append',
    'replace',
    'save-set',
    'rename',
    'delete',
    'thumbnail-size',
  ]),
  dlg('pattern-picker', 'Pattern Picker', ['pattern', 'scale', 'link-with-layer']),
  dlg('custom-shape-picker', 'Custom Shape Picker', ['shape', 'libraries']),
  dlg('layer-style', 'Layer Style', ['styles', 'blend-mode', 'opacity', 'contour', 'noise']),
  dlg('blending-options', 'Blending Options', [
    'blend-mode',
    'opacity',
    'fill-opacity',
    'knockout',
    'blend-if',
  ]),
  dlg('layer-properties', 'Layer Properties', ['name', 'colour']),
  dlg('new-layer', 'New Layer', [
    'name',
    'clipping-mask',
    'colour',
    'mode',
    'opacity',
    'fill-neutral-colour',
  ]),
  dlg('adjustment', 'Adjustment Properties', ['preset', 'auto', 'parameters'], 'live'),
  dlg('filter', 'Filter', ['parameters', 'preview-zoom', 'channel-preview'], 'live'),
  wsp('select-and-mask', 'Select and Mask', [
    'view-mode',
    'radius',
    'smooth',
    'feather',
    'contrast',
    'shift-edge',
    'output-to',
    'decontaminate-colours',
  ]),
  wsp('content-aware-fill', 'Content-Aware Fill', ['sampling-area', 'fill-settings', 'output-to']),
  wsp('liquify', 'Liquify', ['brush', 'density', 'pressure', 'rate', 'mask', 'reconstruct']),
  wsp('vanishing-point', 'Vanishing Point', ['planes', 'grid-size', 'heal', 'angle']),
  wsp('lens-correction', 'Lens Correction', [
    'camera-make',
    'lens-model',
    'distortion',
    'vignette',
    'chromatic-aberration',
  ]),
  wsp('adaptive-wide-angle', 'Adaptive Wide Angle', [
    'correction',
    'focal-length',
    'crop-factor',
    'scale',
  ]),
  wsp('perspective-warp', 'Perspective Warp', ['layout', 'warp', 'grid']),
  wsp('puppet-warp', 'Puppet Warp', ['pins', 'density', 'expansion', 'mode']),
  wsp('camera-raw', 'Camera Raw', [
    'profile',
    'white-balance',
    'exposure',
    'curves',
    'colour-mixer',
    'detail',
    'optics',
    'geometry',
    'effects',
    'calibration',
    'masks',
    'presets',
    'snapshots',
  ]),
  wsp('neural-filters', 'Neural Filters', ['filter', 'parameters', 'output']),
  wsp('filter-gallery', 'Filter Gallery', ['filters', 'parameters', 'preview-zoom']),
  wsp('blur-gallery', 'Blur Gallery', ['blur-type', 'pins', 'bokeh', 'motion-effects']),
  wsp('lighting-effects', 'Lighting Effects', ['lights', 'texture-channel', 'gloss', 'material']),
  dlg('hdr-toning', 'HDR Toning', [
    'method',
    'edge-glow',
    'tone-and-detail',
    'colour',
    'toning-curve',
  ]),
  dlg('merge-to-hdr', 'Merge to HDR', ['files', 'align', 'deghost', 'tone-in-camera-raw']),
  dlg('photomerge', 'Photomerge', [
    'files',
    'layout',
    'blend-images',
    'vignette-removal',
    'content-aware-fill-transparent',
  ]),
  wsp('sky-replacement', 'Sky Replacement', [
    'sky',
    'shift-edge',
    'fade-edge',
    'brightness',
    'temperature',
    'scale',
    'flip',
    'foreground-lighting',
  ]),
  dlg('print', 'Print', [
    'printer',
    'copies',
    'layout',
    'colour-handling',
    'printer-profile',
    'rendering-intent',
    'marks',
    'functions',
  ]),
  dlg('proof-setup', 'Proof Setup', [
    'device-to-simulate',
    'preserve-rgb-numbers',
    'rendering-intent',
    'black-point-compensation',
    'simulate-paper-colour',
  ]),
  dlg('colour-settings', 'Colour Settings', [
    'working-spaces',
    'colour-management-policies',
    'conversion-options',
    'advanced-controls',
  ]),
  dlg('assign-profile', 'Assign Profile', ['profile', 'dont-colour-manage']),
  dlg('convert-profile', 'Convert to Profile', [
    'destination-space',
    'engine',
    'intent',
    'black-point-compensation',
    'dither',
    'flatten',
  ]),
  dlg('indexed-colour', 'Indexed Colour', [
    'palette',
    'colours',
    'forced',
    'transparency',
    'dither',
    'amount',
  ]),
  dlg('duotone', 'Duotone Options', ['type', 'inks', 'curves', 'overprint-colours']),
  dlg('bitmap', 'Bitmap', ['resolution', 'method', 'angle', 'frequency', 'shape']),
  dlg('colour-table', 'Colour Table', ['palette', 'sort-by']),
  dlg('preferences', 'Preferences', [
    'general',
    'interface',
    'workspace',
    'tools',
    'history-cache',
    'file-handling',
    'performance',
    'cursors',
    'transparency-gamut',
    'units-rulers',
    'guides-grid-slices',
    'plugins',
    'type',
    '3d',
    'technology-previews',
  ]),
  dlg('keyboard-shortcuts', 'Keyboard Shortcuts and Menus', [
    'set',
    'shortcuts-for',
    'menus',
    'toolbar',
  ]),
  dlg('batch', 'Batch', ['set', 'action', 'source', 'destination', 'file-naming', 'errors']),
  dlg('image-processor', 'Image Processor', [
    'source',
    'destination',
    'file-types',
    'resize-to-fit',
    'run-action',
  ]),
  dlg('variables', 'Variables', ['variable-type', 'name', 'layer', 'data-sets']),
  dlg('data-sets', 'Data Sets', ['import', 'apply', 'export-as-files']),
  dlg('script-events-manager', 'Script Events Manager', [
    'enable-events',
    'photoshop-event',
    'script',
  ]),
  dlg(
    'plugin-manager',
    'Plug-in Manager',
    ['plugins', 'enable', 'marketplace'],
    'none',
    false,
    'declarative/sandboxed plugins only — no arbitrary native/UXP code',
  ),
  dlg('file-info', 'File Info', [
    'title',
    'author',
    'description',
    'keywords',
    'copyright',
    'camera-data',
    'origin',
  ]),
  dlg('measurement-scale', 'Measurement Scale', [
    'pixel-length',
    'logical-length',
    'logical-units',
  ]),
  dlg('count', 'Count', ['groups', 'marker-size', 'label-size']),
  dlg('notes', 'Notes', ['author', 'colour', 'text']),
  dlg('system-info', 'System Info', ['engine-version', 'gpu', 'memory', 'scratch-disks'], 'none'),
  dlg('missing-fonts', 'Missing Fonts', ['font', 'substitute', 'batch-resolve']),
  dlg('missing-links', 'Missing Links', ['link', 'relink', 'batch-resolve']),
  dlg('profile-mismatch', 'Profile Mismatch', [
    'embedded-profile',
    'working-space',
    'policy',
    'batch-resolve',
  ]),
];

export function searchDialogs(query: string): DialogDef[] {
  const q = query.trim().toLowerCase();
  if (!q) return DIALOG_CATALOGUE;
  return DIALOG_CATALOGUE.filter(
    (d) => d.label.toLowerCase().includes(q) || d.fields.some((f) => f.includes(q)),
  );
}

/** Dialog session state machine: commit/cancel/reset with dirty tracking. */
export interface DialogSession {
  dialogId: string;
  initial: Record<string, unknown>;
  values: Record<string, unknown>;
  status: 'open' | 'committed' | 'cancelled';
}

export function openDialog(dialogId: string, initial: Record<string, unknown> = {}): DialogSession {
  if (!DIALOG_CATALOGUE.some((d) => d.id === dialogId))
    throw new Error(`Unknown dialog ${dialogId}`);
  return { dialogId, initial: { ...initial }, values: { ...initial }, status: 'open' };
}

export function dialogDirty(session: DialogSession): boolean {
  return JSON.stringify(session.values) !== JSON.stringify(session.initial);
}

export function dialogEdit(session: DialogSession, patch: Record<string, unknown>): DialogSession {
  if (session.status !== 'open') throw new Error(`Dialog ${session.dialogId} is ${session.status}`);
  return { ...session, values: { ...session.values, ...patch } };
}

/** Alt/Option reset: values return to initial, session stays open. */
export function dialogReset(session: DialogSession): DialogSession {
  if (session.status !== 'open') throw new Error(`Dialog ${session.dialogId} is ${session.status}`);
  return { ...session, values: { ...session.initial } };
}

export function dialogCommit(session: DialogSession): DialogSession {
  if (session.status !== 'open') throw new Error(`Dialog ${session.dialogId} is ${session.status}`);
  return { ...session, status: 'committed' };
}

export function dialogCancel(session: DialogSession): DialogSession {
  if (session.status !== 'open') throw new Error(`Dialog ${session.dialogId} is ${session.status}`);
  return { ...session, values: { ...session.initial }, status: 'cancelled' };
}

/** Image Size live estimate: uncompressed bytes + rough compressed size. */
export function imageSizeEstimate(input: {
  width: number;
  height: number;
  channels?: number | undefined;
  bitDepth?: number | undefined;
  layers?: number | undefined;
}): { pixels: number; uncompressedBytes: number; estimatedPsdBytes: number; megapixels: number } {
  const width = Math.max(1, Math.round(input.width));
  const height = Math.max(1, Math.round(input.height));
  const channels = Math.max(1, input.channels ?? 4);
  const bytesPerChannel = Math.max(1, (input.bitDepth ?? 8) / 8);
  const layers = Math.max(1, input.layers ?? 1);
  const pixels = width * height;
  const uncompressedBytes = Math.round(pixels * channels * bytesPerChannel * layers);
  return {
    pixels,
    uncompressedBytes,
    // PSD RLE typically lands well under raw for photographic content.
    estimatedPsdBytes: Math.round(uncompressedBytes * 0.6) + 4096,
    megapixels: Math.round((pixels / 1_000_000) * 100) / 100,
  };
}

// ---------------------------------------------------------- preset manager

export const PRESET_TYPES = [
  'brushes',
  'swatches',
  'gradients',
  'styles',
  'patterns',
  'contours',
  'tools',
  'shapes',
] as const;
export type PresetType = (typeof PRESET_TYPES)[number];

export interface PresetItem {
  name: string;
  data?: Record<string, unknown> | undefined;
}
export type PresetLibrary = Record<PresetType, PresetItem[]>;

export function emptyPresetLibrary(): PresetLibrary {
  return Object.fromEntries(PRESET_TYPES.map((t) => [t, []])) as unknown as PresetLibrary;
}

export function normalizePresetLibrary(raw: unknown): PresetLibrary {
  const lib = emptyPresetLibrary();
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  for (const type of PRESET_TYPES) {
    const items = Array.isArray(input[type]) ? input[type] : [];
    const seen = new Set<string>();
    for (const item of items.slice(0, 1000)) {
      const name =
        item && typeof item === 'object' && typeof (item as PresetItem).name === 'string'
          ? (item as PresetItem).name.slice(0, 200)
          : null;
      if (!name || seen.has(name)) continue;
      seen.add(name);
      const data = (item as PresetItem).data;
      lib[type].push({
        name,
        ...(data && typeof data === 'object' ? { data: data as Record<string, unknown> } : {}),
      });
    }
  }
  return lib;
}

/**
 * Preset Manager operations: load (replace), append (merge, existing
 * names win), replace (same as load), save-set (export current),
 * reset (clear to built-in = empty user set), rename, delete.
 */
export function presetManagerOp(
  library: PresetLibrary,
  op: {
    type: PresetType;
    action: 'load' | 'append' | 'replace' | 'reset' | 'rename' | 'delete';
    items?: PresetItem[] | undefined;
    name?: string | undefined;
    newName?: string | undefined;
  },
): PresetLibrary {
  const next = normalizePresetLibrary(library);
  if (!PRESET_TYPES.includes(op.type)) throw new Error(`Unknown preset type ${op.type}`);
  const incoming = normalizePresetLibrary({ [op.type]: op.items ?? [] })[op.type];
  switch (op.action) {
    case 'load':
    case 'replace':
      next[op.type] = incoming;
      break;
    case 'append': {
      const names = new Set(next[op.type].map((i) => i.name));
      next[op.type] = [...next[op.type], ...incoming.filter((i) => !names.has(i.name))];
      break;
    }
    case 'reset':
      next[op.type] = [];
      break;
    case 'rename': {
      const item = next[op.type].find((i) => i.name === op.name);
      if (!item || !op.newName)
        throw new Error('Preset rename needs an existing name and a new name');
      if (next[op.type].some((i) => i.name === op.newName && i !== item))
        throw new Error(`Preset ${op.newName} already exists`);
      item.name = op.newName.slice(0, 200);
      break;
    }
    case 'delete':
      next[op.type] = next[op.type].filter((i) => i.name !== op.name);
      break;
  }
  return next;
}

// ------------------------------------------- missing-resource batch resolve

export interface MissingResource {
  kind: 'font' | 'link' | 'profile';
  name: string;
  /** suggested substitute/relink target/profile policy, if known */
  suggestion?: string | undefined;
}

export interface ResolutionDecision {
  kind: MissingResource['kind'];
  name: string;
  action: 'substitute' | 'relink' | 'convert' | 'keep' | 'skip';
  target?: string;
}

/**
 * Batch resolution plan for the missing fonts/links/profile-mismatch
 * dialogs: one decision per resource, applying a per-kind policy with
 * per-item overrides. Unresolvable items are skipped, never faked.
 */
export function resolutionPlan(
  missing: MissingResource[],
  policy: Partial<Record<MissingResource['kind'], string>> = {},
  overrides: Record<string, string> = {},
): { decisions: ResolutionDecision[]; resolved: number; skipped: number } {
  const decisions = missing.map((m): ResolutionDecision => {
    const choice = overrides[m.name] ?? policy[m.kind] ?? 'suggested';
    if (choice === 'skip') return { kind: m.kind, name: m.name, action: 'skip' };
    if (m.kind === 'profile') {
      if (choice === 'keep') return { kind: m.kind, name: m.name, action: 'keep' };
      return { kind: m.kind, name: m.name, action: 'convert', target: m.suggestion ?? 'srgb' };
    }
    const target = choice === 'suggested' ? m.suggestion : choice;
    if (!target) return { kind: m.kind, name: m.name, action: 'skip' };
    return {
      kind: m.kind,
      name: m.name,
      action: m.kind === 'font' ? 'substitute' : 'relink',
      target,
    };
  });
  const skipped = decisions.filter((d) => d.action === 'skip').length;
  return { decisions, resolved: decisions.length - skipped, skipped };
}
