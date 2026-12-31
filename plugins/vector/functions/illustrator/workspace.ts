export interface WorkspacePreset {
  id: string;
  label: string;
  sidebarTabs: string[];
  tools: 'basic' | 'advanced';
  toolbarColumns: 1 | 2;
  touch: boolean;
}

export const WORKSPACE_PRESETS: [WorkspacePreset, ...WorkspacePreset[]] = [
  {
    id: 'essentials',
    label: 'Essentials',
    sidebarTabs: ['appearance', 'layers', 'swatches', 'styles'],
    tools: 'basic',
    toolbarColumns: 1,
    touch: false,
  },
  {
    id: 'essentials-classic',
    label: 'Essentials Classic',
    sidebarTabs: ['layers', 'appearance', 'swatches', 'type', 'brushes', 'symbols'],
    tools: 'advanced',
    toolbarColumns: 2,
    touch: false,
  },
  {
    id: 'layout',
    label: 'Layout',
    sidebarTabs: ['layers', 'type', 'appearance', 'styles'],
    tools: 'basic',
    toolbarColumns: 1,
    touch: false,
  },
  {
    id: 'painting',
    label: 'Painting',
    sidebarTabs: ['brushes', 'swatches', 'appearance', 'transparency'],
    tools: 'advanced',
    toolbarColumns: 2,
    touch: false,
  },
  {
    id: 'printing-proofing',
    label: 'Printing and Proofing',
    sidebarTabs: ['prepress', 'swatches', 'appearance', 'layers'],
    tools: 'basic',
    toolbarColumns: 1,
    touch: false,
  },
  {
    id: 'tracing',
    label: 'Tracing',
    sidebarTabs: ['data', 'layers', 'appearance'],
    tools: 'basic',
    toolbarColumns: 1,
    touch: false,
  },
  {
    id: 'typography',
    label: 'Typography',
    sidebarTabs: ['type', 'styles', 'appearance', 'layers'],
    tools: 'basic',
    toolbarColumns: 1,
    touch: false,
  },
  {
    id: 'web',
    label: 'Web',
    sidebarTabs: ['export', 'layers', 'appearance', 'swatches'],
    tools: 'basic',
    toolbarColumns: 1,
    touch: false,
  },
  {
    id: 'touch',
    label: 'Touch',
    sidebarTabs: ['appearance', 'layers', 'brushes'],
    tools: 'basic',
    toolbarColumns: 1,
    touch: true,
  },
];

export interface CustomWorkspace extends WorkspacePreset {
  custom: true;
  shortcuts: Record<string, string>;
  customToolbar: string[];
}

export type PanelDockState = 'docked' | 'floating' | 'collapsed-icons';

/** Illustrator default shortcut set (tools + headline commands). */
export const DEFAULT_SHORTCUTS: Record<string, string> = {
  'tool.selection': 'v',
  'tool.direct-selection': 'a',
  'tool.magic-wand': 'y',
  'tool.lasso': 'q',
  'tool.pen': 'p',
  'tool.add-anchor': '=',
  'tool.delete-anchor': '-',
  'tool.anchor': 'shift+c',
  'tool.curvature': 'shift+~',
  'tool.type': 't',
  'tool.type-on-path': 'shift+t',
  'tool.line': '\\',
  'tool.rectangle': 'm',
  'tool.ellipse': 'l',
  'tool.paintbrush': 'b',
  'tool.pencil': 'n',
  'tool.shaper': 'shift+n',
  'tool.blob-brush': 'shift+b',
  'tool.eraser': 'shift+e',
  'tool.scissors': 'c',
  'tool.knife': 'k',
  'tool.rotate': 'r',
  'tool.reflect': 'o',
  'tool.scale': 's',
  'tool.width': 'shift+w',
  'tool.warp': 'shift+r',
  'tool.free-transform': 'e',
  'tool.shape-builder': 'shift+m',
  'tool.perspective-grid': 'shift+p',
  'tool.perspective-selection': 'shift+v',
  'tool.mesh': 'u',
  'tool.gradient': 'g',
  'tool.eyedropper': 'i',
  'tool.blend': 'w',
  'tool.symbol-sprayer': 'shift+s',
  'tool.artboard': 'shift+o',
  'tool.slice': 'shift+k',
  'tool.hand': 'h',
  'tool.zoom': 'z',
  'command.swap-fill-stroke': 'x',
  'command.default-fill-stroke': 'd',
  'command.no-fill': '/',
  'command.group': 'mod+g',
  'command.ungroup': 'mod+shift+g',
  'command.clipping-mask': 'mod+7',
  'command.undo': 'mod+z',
  'command.redo': 'mod+shift+z',
  'command.copy': 'mod+c',
  'command.paste': 'mod+v',
  'command.paste-in-front': 'mod+f',
  'command.paste-in-back': 'mod+b',
  'command.save': 'mod+s',
  'command.export-screens': 'mod+alt+e',
};

export interface ShortcutConflict {
  key: string;
  commands: string[];
}

export interface VectorPreferences {
  general: {
    keyboardIncrement: number;
    constrainAngle: number;
    cornerRadius: number;
    toolTips: boolean;
    richToolTips: boolean;
    antiAliasedArtwork: boolean;
    preciseCursors: boolean;
    transformPatternTiles: boolean;
    scaleStrokes: boolean;
    usePreviewBounds: boolean;
  };
  selectionAnchor: {
    tolerance: number;
    anchorSize: number;
    handleSize: number;
    highlightOnHover: boolean;
    showHandles: boolean;
    anchorStyle: 'square' | 'round';
    handleStyle: 'square' | 'round';
    anchorColor: string;
  };
  type: {
    sizeIncrement: number;
    leadingIncrement: number;
    baselineShiftIncrement: number;
    trackingIncrement: number;
    greekingBelow: number;
    fontPreviewSize: number;
    missingGlyphProtection: boolean;
    selectTypeByPath: boolean;
  };
  units: {
    general: 'pt' | 'mm' | 'cm' | 'in' | 'px';
    stroke: 'pt' | 'mm' | 'px';
    type: 'pt' | 'px';
    eastAsian: 'q' | 'h' | 'pt';
  };
  guidesGrid: {
    guideColor: string;
    guideStyle: 'lines' | 'dots';
    gridlineEvery: number;
    subdivisions: number;
    gridsInBack: boolean;
    smartGuides: boolean;
    smartGuideLabels: boolean;
    constructionGuides: boolean;
    objectHighlighting: boolean;
    spacingGuides: boolean;
    smartGuideColor: string;
    transformToolGuides: boolean;
    anchorPathLabels: boolean;
    measurementLabels: boolean;
    glyphGuides: boolean;
  };
  userInterface: {
    brightness: 'dark' | 'medium-dark' | 'medium-light' | 'light';
    canvasColor: string;
    autoCollapsePanels: boolean;
    touchWorkspace: boolean;
  };
  performance: {
    gpuPreview: boolean;
    animatedZoom: boolean;
    realTimeDrawing: boolean;
    historyStates: number;
  };
  fileHandling: {
    pdfCompatibility: boolean;
    updateLinkedFiles: 'ask' | 'always' | 'never';
    clipboardFormat: 'aicb' | 'svg' | 'pdf';
    copyAsSvg: boolean;
  };
  appearanceOfBlack: {
    display: 'accurate' | 'rich';
    export: 'accurate' | 'rich';
  };
  accessibility: {
    highContrastUi: boolean;
    guideColorCvd: string;
    selectionColorCvd: string;
    announceSelection: boolean;
  };
  slices: { showNumbers: boolean; lineColor: string };
  hyphens: { language: string; hyphenate: boolean };
  scratch: { storageQuotaMb: number; pluginsFolder: string };
}
export { defaultVectorPreferences } from './default-vector-preferences';
