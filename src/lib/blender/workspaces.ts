import type {
  BlenderEditorArea,
  BlenderEditorType,
  BlenderObjectKind,
  BlenderSceneDocument,
  BlenderWorkspace,
  BlenderWorkspacePreferences,
  BlenderWorkspaces,
} from './scene-types';

/** Workspaces, editors & customisation engine (slice 37, §19):
 * pure, shared. Built-in workspace layouts, editor areas/regions,
 * context-sensitive properties tabs, preferences, theme codec,
 * studio-light library, quick favourites, pie menus, fuzzy search,
 * tooltips, status bar, layout persistence + multi-panel sync.
 * Mutations run server-side via blender.workspacesOperator. */

export const WORKSPACES_CATALOGUE = {
  operators: [
    'activateWorkspace',
    'addWorkspace',
    'duplicateWorkspace',
    'deleteWorkspace',
    'renameWorkspace',
    'reorderWorkspace',
    'pinScene',
    'setAddonFilter',
    'splitArea',
    'joinArea',
    'swapAreas',
    'duplicateArea',
    'setAreaType',
    'setActiveArea',
    'toggleRegion',
    'flipRegion',
    'setPropertiesTab',
    'updatePreference',
    'applyThemePreset',
    'setThemeColor',
    'exportTheme',
    'importTheme',
    'addStudioLight',
    'removeStudioLight',
    'toggleFavourite',
    'setFavouritesMode',
    'invokePie',
    'markSaved',
    'markDirty',
    'autosave',
    'undoLayout',
    'redoLayout',
    'registerPanel',
    'panelSync',
    'restoreLayout',
    'resetWorkspaces',
  ] as const,
  editorTypes: [
    'viewport3d',
    'image',
    'uv',
    'shader',
    'geometryNode',
    'compositor',
    'textureNode',
    'timeline',
    'dopeSheet',
    'graph',
    'nla',
    'sequencer',
    'movieClip',
    'spreadsheet',
    'outliner',
    'properties',
    'fileBrowser',
    'assetBrowser',
    'text',
    'console',
    'info',
    'preferences',
    'drivers',
  ] as const,
  editorLabels: {
    viewport3d: '3D Viewport',
    image: 'Image Editor',
    uv: 'UV Editor',
    shader: 'Shader Editor',
    geometryNode: 'Geometry Node Editor',
    compositor: 'Compositor',
    textureNode: 'Texture Node Editor',
    timeline: 'Timeline',
    dopeSheet: 'Dope Sheet',
    graph: 'Graph Editor',
    nla: 'Nonlinear Animation',
    sequencer: 'Video Sequencer',
    movieClip: 'Movie Clip Editor',
    spreadsheet: 'Spreadsheet',
    outliner: 'Outliner',
    properties: 'Properties',
    fileBrowser: 'File Browser',
    assetBrowser: 'Asset Browser',
    text: 'Text Editor',
    console: 'Python Console',
    info: 'Info',
    preferences: 'Preferences',
    drivers: 'Drivers',
  } as Record<BlenderEditorType, string>,
  propertiesTabs: [
    'tool',
    'render',
    'output',
    'viewLayer',
    'scene',
    'world',
    'object',
    'modifiers',
    'particles',
    'physics',
    'constraints',
    'data',
    'material',
    'texture',
  ] as const,
  regions: ['header', 'toolShelf', 'sidebar', 'statusBar'] as const,
  themePresets: ['blenderDark', 'blenderLight', 'highContrast'] as const,
  themeColorKeys: [
    'ui.background',
    'ui.text',
    'ui.accent',
    'ui.header',
    'viewport.background',
    'viewport.grid',
    'viewport.selection',
    'viewport.active',
    'node.background',
    'node.header',
    'sequencer.background',
    'sequencer.strip',
    'graph.background',
    'graph.curve',
  ] as const,
  pieMenus: [
    'shading',
    'pivot',
    'orientation',
    'snap',
    'mode',
    'proportional',
    'transform',
  ] as const,
  favouritesModes: ['object', 'edit', 'sculpt', 'pose', 'paint', 'uv'] as const,
};

const THEME_PRESETS: Record<string, Record<string, string>> = {
  blenderDark: {
    'ui.background': '#2b2b2b',
    'ui.text': '#e6e6e6',
    'ui.accent': '#4772b3',
    'ui.header': '#232323',
    'viewport.background': '#3d3d3d',
    'viewport.grid': '#555555',
    'viewport.selection': '#ed9d13',
    'viewport.active': '#f5d90a',
    'node.background': '#2e2e2e',
    'node.header': '#1d1d1d',
    'sequencer.background': '#262626',
    'sequencer.strip': '#4a6b8a',
    'graph.background': '#262626',
    'graph.curve': '#7ac74f',
  },
  blenderLight: {
    'ui.background': '#e8e8e8',
    'ui.text': '#1a1a1a',
    'ui.accent': '#2f6fb2',
    'ui.header': '#d4d4d4',
    'viewport.background': '#c9c9c9',
    'viewport.grid': '#a8a8a8',
    'viewport.selection': '#d97c06',
    'viewport.active': '#b8860b',
    'node.background': '#dedede',
    'node.header': '#c2c2c2',
    'sequencer.background': '#dcdcdc',
    'sequencer.strip': '#7aa3c4',
    'graph.background': '#dcdcdc',
    'graph.curve': '#3d8b1e',
  },
  highContrast: {
    'ui.background': '#000000',
    'ui.text': '#ffffff',
    'ui.accent': '#ffff00',
    'ui.header': '#000000',
    'viewport.background': '#000000',
    'viewport.grid': '#ffffff',
    'viewport.selection': '#ff00ff',
    'viewport.active': '#00ffff',
    'node.background': '#000000',
    'node.header': '#222222',
    'sequencer.background': '#000000',
    'sequencer.strip': '#ffff00',
    'graph.background': '#000000',
    'graph.curve': '#00ff00',
  },
};

export const PIE_MENUS: Record<
  string,
  { label: string; shortcut: string; items: { id: string; label: string; python: string }[] }
> = {
  shading: {
    label: 'Shading',
    shortcut: 'Z',
    items: [
      {
        id: 'wireframe',
        label: 'Wireframe',
        python: "bpy.context.space_data.shading.type = 'WIREFRAME'",
      },
      { id: 'solid', label: 'Solid', python: "bpy.context.space_data.shading.type = 'SOLID'" },
      {
        id: 'material',
        label: 'Material Preview',
        python: "bpy.context.space_data.shading.type = 'MATERIAL'",
      },
      {
        id: 'rendered',
        label: 'Rendered',
        python: "bpy.context.space_data.shading.type = 'RENDERED'",
      },
    ],
  },
  pivot: {
    label: 'Pivot Point',
    shortcut: '.',
    items: [
      {
        id: 'boundingBox',
        label: 'Bounding Box Center',
        python: "bpy.context.scene.tool_settings.transform_pivot_point = 'BOUNDING_BOX_CENTER'",
      },
      {
        id: 'cursor',
        label: '3D Cursor',
        python: "bpy.context.scene.tool_settings.transform_pivot_point = 'CURSOR'",
      },
      {
        id: 'individual',
        label: 'Individual Origins',
        python: "bpy.context.scene.tool_settings.transform_pivot_point = 'INDIVIDUAL_ORIGINS'",
      },
      {
        id: 'median',
        label: 'Median Point',
        python: "bpy.context.scene.tool_settings.transform_pivot_point = 'MEDIAN_POINT'",
      },
      {
        id: 'active',
        label: 'Active Element',
        python: "bpy.context.scene.tool_settings.transform_pivot_point = 'ACTIVE_ELEMENT'",
      },
    ],
  },
  orientation: {
    label: 'Transform Orientation',
    shortcut: ',',
    items: ['global', 'local', 'normal', 'gimbal', 'view', 'cursor'].map((id) => ({
      id,
      label: id[0]?.toUpperCase() + id.slice(1),
      python: `bpy.context.scene.transform_orientation_slots[0].type = '${id.toUpperCase()}'`,
    })),
  },
  snap: {
    label: 'Snap',
    shortcut: 'Shift+S',
    items: [
      {
        id: 'selectionToGrid',
        label: 'Selection to Grid',
        python: 'bpy.ops.view3d.snap_selected_to_grid()',
      },
      {
        id: 'selectionToCursor',
        label: 'Selection to Cursor',
        python: 'bpy.ops.view3d.snap_selected_to_cursor()',
      },
      {
        id: 'cursorToSelected',
        label: 'Cursor to Selected',
        python: 'bpy.ops.view3d.snap_cursor_to_selected()',
      },
      {
        id: 'cursorToWorld',
        label: 'Cursor to World Origin',
        python: 'bpy.ops.view3d.snap_cursor_to_center()',
      },
      {
        id: 'selectionToActive',
        label: 'Selection to Active',
        python: 'bpy.ops.view3d.snap_selected_to_active()',
      },
    ],
  },
  mode: {
    label: 'Mode',
    shortcut: 'Ctrl+Tab',
    items: ['object', 'edit', 'sculpt', 'pose', 'vertexPaint', 'weightPaint', 'texturePaint'].map(
      (id) => ({
        id,
        label: id.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()),
        python: `bpy.ops.object.mode_set(mode='${id.replace(/([A-Z])/g, '_$1').toUpperCase()}')`,
      }),
    ),
  },
  proportional: {
    label: 'Proportional Editing',
    shortcut: 'O',
    items: ['disabled', 'enabled', 'connected'].map((id) => ({
      id,
      label: id[0]?.toUpperCase() + id.slice(1),
      python: `bpy.context.scene.tool_settings.use_proportional_edit = ${id !== 'disabled' ? 'True' : 'False'}`,
    })),
  },
  transform: {
    label: 'Transform',
    shortcut: 'Alt+Space',
    items: [
      { id: 'move', label: 'Move', python: 'bpy.ops.transform.translate()' },
      { id: 'rotate', label: 'Rotate', python: 'bpy.ops.transform.rotate()' },
      { id: 'scale', label: 'Scale', python: 'bpy.ops.transform.resize()' },
      {
        id: 'annotate',
        label: 'Annotate',
        python: "bpy.ops.wm.tool_set_by_id(name='builtin.annotate')",
      },
    ],
  },
};

interface SearchEntry {
  kind: 'operator' | 'menu' | 'node';
  id: string;
  label: string;
  shortcut: string;
  python: string;
  description: string;
}

const SEARCH_CATALOGUE: SearchEntry[] = [
  {
    kind: 'operator',
    id: 'object.add',
    label: 'Add Object',
    shortcut: 'Shift+A',
    python: 'bpy.ops.mesh.primitive_cube_add()',
    description: 'Add a new object to the scene',
  },
  {
    kind: 'operator',
    id: 'object.delete',
    label: 'Delete Object',
    shortcut: 'X',
    python: 'bpy.ops.object.delete()',
    description: 'Delete selected objects',
  },
  {
    kind: 'operator',
    id: 'object.duplicate',
    label: 'Duplicate Object',
    shortcut: 'Shift+D',
    python: 'bpy.ops.object.duplicate()',
    description: 'Duplicate selected objects',
  },
  {
    kind: 'operator',
    id: 'transform.translate',
    label: 'Move',
    shortcut: 'G',
    python: 'bpy.ops.transform.translate()',
    description: 'Move selected items',
  },
  {
    kind: 'operator',
    id: 'transform.rotate',
    label: 'Rotate',
    shortcut: 'R',
    python: 'bpy.ops.transform.rotate()',
    description: 'Rotate selected items',
  },
  {
    kind: 'operator',
    id: 'transform.resize',
    label: 'Scale',
    shortcut: 'S',
    python: 'bpy.ops.transform.resize()',
    description: 'Scale selected items',
  },
  {
    kind: 'operator',
    id: 'mesh.extrude',
    label: 'Extrude Region',
    shortcut: 'E',
    python: 'bpy.ops.mesh.extrude_region_move()',
    description: 'Extrude selected faces',
  },
  {
    kind: 'operator',
    id: 'mesh.loopcut',
    label: 'Loop Cut',
    shortcut: 'Ctrl+R',
    python: 'bpy.ops.mesh.loopcut_slide()',
    description: 'Insert a loop cut',
  },
  {
    kind: 'operator',
    id: 'mesh.bevel',
    label: 'Bevel',
    shortcut: 'Ctrl+B',
    python: 'bpy.ops.mesh.bevel()',
    description: 'Bevel selected edges',
  },
  {
    kind: 'operator',
    id: 'render.render',
    label: 'Render Image',
    shortcut: 'F12',
    python: 'bpy.ops.render.render()',
    description: 'Render the active scene',
  },
  {
    kind: 'operator',
    id: 'wm.save',
    label: 'Save File',
    shortcut: 'Ctrl+S',
    python: 'bpy.ops.wm.save_mainfile()',
    description: 'Save the current file',
  },
  {
    kind: 'operator',
    id: 'ed.undo',
    label: 'Undo',
    shortcut: 'Ctrl+Z',
    python: 'bpy.ops.ed.undo()',
    description: 'Undo the last action',
  },
  {
    kind: 'menu',
    id: 'view3d.add',
    label: 'Add Menu',
    shortcut: 'Shift+A',
    python: "bpy.ops.wm.call_menu(name='VIEW3D_MT_add')",
    description: 'Open the Add menu',
  },
  {
    kind: 'menu',
    id: 'view3d.snap',
    label: 'Snap Menu',
    shortcut: 'Shift+S',
    python: "bpy.ops.wm.call_menu(name='VIEW3D_MT_snap')",
    description: 'Open the Snap menu',
  },
  {
    kind: 'menu',
    id: 'object.context',
    label: 'Object Context Menu',
    shortcut: 'W',
    python: "bpy.ops.wm.call_menu(name='VIEW3D_MT_object_context_menu')",
    description: 'Open the object context menu',
  },
  {
    kind: 'node',
    id: 'shader.principled',
    label: 'Principled BSDF',
    shortcut: '',
    python: "tree.nodes.new('ShaderNodeBsdfPrincipled')",
    description: 'Add a Principled BSDF shader node',
  },
  {
    kind: 'node',
    id: 'shader.texImage',
    label: 'Image Texture',
    shortcut: '',
    python: "tree.nodes.new('ShaderNodeTexImage')",
    description: 'Add an Image Texture node',
  },
  {
    kind: 'node',
    id: 'geometry.distribute',
    label: 'Distribute Points on Faces',
    shortcut: '',
    python: "tree.nodes.new('GeometryNodeDistributePointsOnFaces')",
    description: 'Scatter points over faces',
  },
  {
    kind: 'node',
    id: 'geometry.instance',
    label: 'Instance on Points',
    shortcut: '',
    python: "tree.nodes.new('GeometryNodeInstanceOnPoints')",
    description: 'Instance geometry on points',
  },
  {
    kind: 'node',
    id: 'compositor.blur',
    label: 'Blur',
    shortcut: '',
    python: "tree.nodes.new('CompositorNodeBlur')",
    description: 'Blur the compositor image',
  },
];

const BUILTIN_LAYOUTS: [string, string, [BlenderEditorType, number, number, number, number][]][] = [
  [
    'layout',
    'Layout',
    [
      ['viewport3d', 0, 0, 0.78, 0.92],
      ['outliner', 0.78, 0, 0.22, 0.4],
      ['properties', 0.78, 0.4, 0.22, 0.52],
      ['timeline', 0, 0.92, 1, 0.08],
    ],
  ],
  [
    'modelling',
    'Modelling',
    [
      ['viewport3d', 0, 0, 0.78, 1],
      ['outliner', 0.78, 0, 0.22, 0.4],
      ['properties', 0.78, 0.4, 0.22, 0.6],
    ],
  ],
  [
    'sculpting',
    'Sculpting',
    [
      ['viewport3d', 0, 0, 0.8, 1],
      ['properties', 0.8, 0, 0.2, 1],
    ],
  ],
  [
    'uv-editing',
    'UV Editing',
    [
      ['uv', 0, 0, 0.5, 1],
      ['viewport3d', 0.5, 0, 0.5, 1],
    ],
  ],
  [
    'texture-paint',
    'Texture Paint',
    [
      ['image', 0, 0, 0.5, 1],
      ['viewport3d', 0.5, 0, 0.5, 1],
    ],
  ],
  [
    'shading',
    'Shading',
    [
      ['viewport3d', 0, 0, 1, 0.55],
      ['shader', 0, 0.55, 0.78, 0.45],
      ['properties', 0.78, 0.55, 0.22, 0.45],
    ],
  ],
  [
    'animation',
    'Animation',
    [
      ['viewport3d', 0, 0, 0.7, 0.7],
      ['outliner', 0.7, 0, 0.3, 0.7],
      ['dopeSheet', 0, 0.7, 1, 0.3],
    ],
  ],
  [
    'rendering',
    'Rendering',
    [
      ['image', 0, 0, 0.78, 1],
      ['properties', 0.78, 0, 0.22, 1],
    ],
  ],
  [
    'compositing',
    'Compositing',
    [
      ['compositor', 0, 0, 0.78, 0.7],
      ['image', 0, 0.7, 0.78, 0.3],
      ['properties', 0.78, 0, 0.22, 1],
    ],
  ],
  [
    'geometry-nodes',
    'Geometry Nodes',
    [
      ['viewport3d', 0, 0, 1, 0.5],
      ['geometryNode', 0, 0.5, 0.78, 0.5],
      ['spreadsheet', 0.78, 0.5, 0.22, 0.5],
    ],
  ],
  [
    'scripting',
    'Scripting',
    [
      ['text', 0, 0, 0.5, 0.7],
      ['console', 0.5, 0, 0.5, 0.7],
      ['info', 0, 0.7, 1, 0.3],
    ],
  ],
  [
    '2d-animation',
    '2D Animation',
    [
      ['viewport3d', 0, 0, 0.78, 0.85],
      ['outliner', 0.78, 0, 0.22, 0.85],
      ['dopeSheet', 0, 0.85, 1, 0.15],
    ],
  ],
  [
    'motion-tracking',
    'Motion Tracking',
    [
      ['movieClip', 0, 0, 0.78, 0.85],
      ['properties', 0.78, 0, 0.22, 0.85],
      ['graph', 0, 0.85, 1, 0.15],
    ],
  ],
  [
    'masking',
    'Masking',
    [
      ['movieClip', 0, 0, 0.78, 1],
      ['properties', 0.78, 0, 0.22, 1],
    ],
  ],
  [
    'video-editing',
    'Video Editing',
    [
      ['sequencer', 0, 0, 1, 0.6],
      ['image', 0, 0.6, 0.6, 0.4],
      ['properties', 0.6, 0.6, 0.4, 0.4],
    ],
  ],
];

let idCounter = 0;
export function workspacesId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

const str = (value: unknown): string => (typeof value === 'string' ? value : '');
const bool = (value: unknown, fallback: boolean): boolean =>
  typeof value === 'boolean' ? value : fallback;
const num = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;
const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));
const HEX = /^#[0-9a-fA-F]{6}$/;

function defaultRegions(): BlenderEditorArea['regions'] {
  return {
    header: { collapsed: false, side: 'top' },
    toolShelf: { collapsed: false, side: 'left' },
    sidebar: { collapsed: true, side: 'right' },
    statusBar: { collapsed: false, side: 'bottom' },
  };
}

export function makeArea(
  type: BlenderEditorType,
  x: number,
  y: number,
  width: number,
  height: number,
  id?: string,
): BlenderEditorArea {
  return { id: id ?? workspacesId('area'), type, x, y, width, height, regions: defaultRegions() };
}

function builtinWorkspaces(): BlenderWorkspace[] {
  return BUILTIN_LAYOUTS.map(([id, name, areas]) => {
    const built = areas.map(([type, x, y, w, h], i) =>
      makeArea(type, x, y, w, h, `${id}-area-${i + 1}`),
    );
    return {
      id,
      name,
      builtin: true,
      icon: id,
      areas: built,
      activeAreaId: built[0]?.id ?? '',
      pinScene: false,
      sceneName: '',
      addonFilter: [],
      propertiesTab: 'object',
    };
  });
}

export function defaultPreferences(): BlenderWorkspacePreferences {
  return {
    resolutionScale: 1,
    lineWidth: 1,
    showSplash: true,
    tooltips: true,
    pythonTooltips: false,
    developerExtras: false,
    themePreset: 'blenderDark',
    keymapPreset: 'blender',
    fontSize: 11,
    uiFont: 'Inter',
    monoFont: 'JetBrains Mono',
    hinting: 'slight',
    subpixel: true,
    input: { dragThreshold: 3, tabletPressure: true, emulateThreeButtonMouse: false },
    navigation: { orbitStyle: 'turntable', zoomToMouse: true, autoDepth: false },
    system: { memoryLimitMb: 4096, undoSteps: 32, computeDevice: 'cpu' },
    filePaths: { textures: '', fonts: '', sounds: '', scripts: '' },
    saveLoad: { compressFile: true, loadUi: true, autoSave: true, autoSaveMinutes: 2 },
    animation: { frameRate: 24, syncToAudio: false, defaultInterpolation: 'bezier' },
    editing: { globalUndo: true, greasePencilUndo: true, sculptUndo: true },
    viewport: { quality: 'high', showGizmos: true, textSize: 12 },
    lights: { studioLight: 'studio-city', matcap: 'matcap-clay' },
    colourManagement: { viewTransform: 'agx', look: 'none', exposure: 0, gamma: 1 },
  };
}

function defaultWorkspaces(): BlenderWorkspaces {
  return {
    workspaces: builtinWorkspaces(),
    activeWorkspaceId: 'layout',
    preferences: defaultPreferences(),
    theme: { name: 'blenderDark', colors: { ...THEME_PRESETS.blenderDark } },
    studioLights: [
      { id: 'studio-city', name: 'City', kind: 'studio', builtin: true, dataUrl: '' },
      { id: 'studio-forest', name: 'Forest', kind: 'studio', builtin: true, dataUrl: '' },
      { id: 'studio-sunset', name: 'Sunset', kind: 'studio', builtin: true, dataUrl: '' },
      { id: 'matcap-clay', name: 'Clay', kind: 'matcap', builtin: true, dataUrl: '' },
      { id: 'matcap-metal', name: 'Metal', kind: 'matcap', builtin: true, dataUrl: '' },
      { id: 'matcap-pearl', name: 'Pearl', kind: 'matcap', builtin: true, dataUrl: '' },
    ],
    quickFavourites: { object: ['object.duplicate', 'transform.translate'] },
    favouritesMode: 'object',
    status: {
      dirty: false,
      saveState: 'saved',
      autosaveAt: 0,
      activeTool: 'select',
      jobLabel: '',
      jobProgress: 0,
    },
    history: { undo: [], redo: [] },
    panels: [],
    revision: 1,
    layoutVersion: 1,
    lastSavedAt: 0,
  };
}

function normalizeArea(
  raw: Partial<BlenderEditorArea> | undefined,
  index: number,
): BlenderEditorArea {
  const type = (WORKSPACES_CATALOGUE.editorTypes as readonly string[]).includes(raw?.type ?? '')
    ? (raw?.type as BlenderEditorType)
    : 'viewport3d';
  const region = (
    value: Partial<BlenderEditorArea['regions']['header']> | undefined,
    fallback: BlenderEditorArea['regions']['header'],
  ) => ({
    collapsed: bool(value?.collapsed, fallback.collapsed),
    side: (['left', 'right', 'top', 'bottom'].includes(value?.side ?? '')
      ? value?.side
      : fallback.side) as BlenderEditorArea['regions']['header']['side'],
  });
  const defaults = defaultRegions();
  return {
    id: str(raw?.id) || `area-${index + 1}`,
    type,
    x: clamp(num(raw?.x, 0), 0, 0.99),
    y: clamp(num(raw?.y, 0), 0, 0.99),
    width: clamp(num(raw?.width, 1), 0.01, 1),
    height: clamp(num(raw?.height, 1), 0.01, 1),
    regions: {
      header: region(raw?.regions?.header, defaults.header),
      toolShelf: region(raw?.regions?.toolShelf, defaults.toolShelf),
      sidebar: region(raw?.regions?.sidebar, defaults.sidebar),
      statusBar: region(raw?.regions?.statusBar, defaults.statusBar),
    },
  };
}

function normalizePreferences(
  raw: Partial<BlenderWorkspacePreferences> | undefined,
): BlenderWorkspacePreferences {
  const base = defaultPreferences();
  const prefs: BlenderWorkspacePreferences = {
    resolutionScale: clamp(num(raw?.resolutionScale, base.resolutionScale), 0.5, 4),
    lineWidth: clamp(num(raw?.lineWidth, base.lineWidth), 0.5, 4),
    showSplash: bool(raw?.showSplash, base.showSplash),
    tooltips: bool(raw?.tooltips, base.tooltips),
    pythonTooltips: bool(raw?.pythonTooltips, base.pythonTooltips),
    developerExtras: bool(raw?.developerExtras, base.developerExtras),
    themePreset: str(raw?.themePreset) || base.themePreset,
    keymapPreset: str(raw?.keymapPreset) || base.keymapPreset,
    fontSize: clamp(num(raw?.fontSize, base.fontSize), 8, 32),
    uiFont: str(raw?.uiFont).slice(0, 80) || base.uiFont,
    monoFont: str(raw?.monoFont).slice(0, 80) || base.monoFont,
    hinting: (['none', 'slight', 'full'].includes(raw?.hinting ?? '')
      ? raw?.hinting
      : base.hinting) as BlenderWorkspacePreferences['hinting'],
    subpixel: bool(raw?.subpixel, base.subpixel),
    input: {
      dragThreshold: clamp(num(raw?.input?.dragThreshold, base.input.dragThreshold), 0, 64),
      tabletPressure: bool(raw?.input?.tabletPressure, base.input.tabletPressure),
      emulateThreeButtonMouse: bool(
        raw?.input?.emulateThreeButtonMouse,
        base.input.emulateThreeButtonMouse,
      ),
    },
    navigation: {
      orbitStyle: raw?.navigation?.orbitStyle === 'trackball' ? 'trackball' : 'turntable',
      zoomToMouse: bool(raw?.navigation?.zoomToMouse, base.navigation.zoomToMouse),
      autoDepth: bool(raw?.navigation?.autoDepth, base.navigation.autoDepth),
    },
    system: {
      memoryLimitMb: clamp(num(raw?.system?.memoryLimitMb, base.system.memoryLimitMb), 256, 262144),
      undoSteps: Math.round(clamp(num(raw?.system?.undoSteps, base.system.undoSteps), 1, 256)),
      computeDevice: str(raw?.system?.computeDevice).slice(0, 40) || base.system.computeDevice,
    },
    filePaths: {
      textures: str(raw?.filePaths?.textures).slice(0, 500),
      fonts: str(raw?.filePaths?.fonts).slice(0, 500),
      sounds: str(raw?.filePaths?.sounds).slice(0, 500),
      scripts: str(raw?.filePaths?.scripts).slice(0, 500),
    },
    saveLoad: {
      compressFile: bool(raw?.saveLoad?.compressFile, base.saveLoad.compressFile),
      loadUi: bool(raw?.saveLoad?.loadUi, base.saveLoad.loadUi),
      autoSave: bool(raw?.saveLoad?.autoSave, base.saveLoad.autoSave),
      autoSaveMinutes: clamp(
        num(raw?.saveLoad?.autoSaveMinutes, base.saveLoad.autoSaveMinutes),
        0.5,
        120,
      ),
    },
    animation: {
      frameRate: clamp(num(raw?.animation?.frameRate, base.animation.frameRate), 1, 240),
      syncToAudio: bool(raw?.animation?.syncToAudio, base.animation.syncToAudio),
      defaultInterpolation:
        str(raw?.animation?.defaultInterpolation).slice(0, 40) ||
        base.animation.defaultInterpolation,
    },
    editing: {
      globalUndo: bool(raw?.editing?.globalUndo, base.editing.globalUndo),
      greasePencilUndo: bool(raw?.editing?.greasePencilUndo, base.editing.greasePencilUndo),
      sculptUndo: bool(raw?.editing?.sculptUndo, base.editing.sculptUndo),
    },
    viewport: {
      quality: str(raw?.viewport?.quality).slice(0, 40) || base.viewport.quality,
      showGizmos: bool(raw?.viewport?.showGizmos, base.viewport.showGizmos),
      textSize: clamp(num(raw?.viewport?.textSize, base.viewport.textSize), 8, 48),
    },
    lights: {
      studioLight: str(raw?.lights?.studioLight).slice(0, 100) || base.lights.studioLight,
      matcap: str(raw?.lights?.matcap).slice(0, 100) || base.lights.matcap,
    },
    colourManagement: {
      viewTransform:
        str(raw?.colourManagement?.viewTransform).slice(0, 40) ||
        base.colourManagement.viewTransform,
      look: str(raw?.colourManagement?.look).slice(0, 40) || base.colourManagement.look,
      exposure: clamp(num(raw?.colourManagement?.exposure, 0), -10, 10),
      gamma: clamp(num(raw?.colourManagement?.gamma, 1), 0.1, 4),
    },
  };
  return prefs;
}

export function normalizeWorkspaces(document: BlenderSceneDocument): BlenderWorkspaces {
  const raw = (document.workspaces ?? {}) as Partial<BlenderWorkspaces>;
  const base = defaultWorkspaces();
  const seen = new Set<string>();
  const workspaces = (
    Array.isArray(raw.workspaces) && raw.workspaces.length ? raw.workspaces : base.workspaces
  )
    .slice(0, 64)
    .map((entry, i) => {
      let id = str(entry?.id) || `workspace-${i + 1}`;
      while (seen.has(id)) id = `${id}-2`;
      seen.add(id);
      const areas = (
        Array.isArray(entry?.areas) && entry.areas.length
          ? entry.areas
          : [makeArea('viewport3d', 0, 0, 1, 1)]
      )
        .slice(0, 32)
        .map(normalizeArea);
      return {
        id,
        name: str(entry?.name).slice(0, 80) || `Workspace ${i + 1}`,
        builtin: entry?.builtin === true,
        icon: str(entry?.icon).slice(0, 40) || id,
        areas,
        activeAreaId: areas.some((a) => a.id === entry?.activeAreaId)
          ? (entry?.activeAreaId as string)
          : (areas[0]?.id ?? ''),
        pinScene: entry?.pinScene === true,
        sceneName: str(entry?.sceneName).slice(0, 120),
        addonFilter: (Array.isArray(entry?.addonFilter) ? entry.addonFilter : [])
          .filter((v): v is string => typeof v === 'string')
          .slice(0, 128),
        propertiesTab: (WORKSPACES_CATALOGUE.propertiesTabs as readonly string[]).includes(
          entry?.propertiesTab ?? '',
        )
          ? (entry?.propertiesTab as string)
          : 'object',
      } satisfies BlenderWorkspace;
    });
  const colors: Record<string, string> = { ...THEME_PRESETS.blenderDark };
  if (raw.theme?.colors && typeof raw.theme.colors === 'object') {
    for (const [key, value] of Object.entries(raw.theme.colors).slice(0, 128)) {
      if (typeof value === 'string' && HEX.test(value))
        colors[key.slice(0, 60)] = value.toLowerCase();
    }
  }
  const favourites: Record<string, string[]> = {};
  if (raw.quickFavourites && typeof raw.quickFavourites === 'object') {
    for (const [mode, list] of Object.entries(raw.quickFavourites).slice(0, 16)) {
      favourites[mode.slice(0, 40)] = (Array.isArray(list) ? list : [])
        .filter((v): v is string => typeof v === 'string')
        .slice(0, 64);
    }
  }
  const state: BlenderWorkspaces = {
    workspaces,
    activeWorkspaceId: workspaces.some((w) => w.id === raw.activeWorkspaceId)
      ? (raw.activeWorkspaceId as string)
      : (workspaces[0]?.id ?? 'layout'),
    preferences: normalizePreferences(raw.preferences),
    theme: { name: str(raw.theme?.name).slice(0, 60) || 'blenderDark', colors },
    studioLights: (Array.isArray(raw.studioLights) && raw.studioLights.length
      ? raw.studioLights
      : base.studioLights
    )
      .slice(0, 128)
      .map((entry, i) => ({
        id: str(entry?.id) || `light-${i + 1}`,
        name: str(entry?.name).slice(0, 80) || `Light ${i + 1}`,
        kind: entry?.kind === 'matcap' ? ('matcap' as const) : ('studio' as const),
        builtin: entry?.builtin === true,
        dataUrl: str(entry?.dataUrl).slice(0, 2_000_000),
      })),
    quickFavourites: Object.keys(favourites).length ? favourites : base.quickFavourites,
    favouritesMode: str(raw.favouritesMode).slice(0, 40) || 'object',
    status: {
      dirty: raw.status?.dirty === true,
      saveState: (['saved', 'unsaved', 'autosaved'].includes(raw.status?.saveState ?? '')
        ? raw.status?.saveState
        : 'saved') as BlenderWorkspaces['status']['saveState'],
      autosaveAt: num(raw.status?.autosaveAt, 0),
      activeTool: str(raw.status?.activeTool).slice(0, 60) || 'select',
      jobLabel: str(raw.status?.jobLabel).slice(0, 120),
      jobProgress: clamp(num(raw.status?.jobProgress, 0), 0, 1),
    },
    history: {
      undo: (Array.isArray(raw.history?.undo) ? raw.history.undo : [])
        .filter((v): v is string => typeof v === 'string')
        .slice(-256),
      redo: (Array.isArray(raw.history?.redo) ? raw.history.redo : [])
        .filter((v): v is string => typeof v === 'string')
        .slice(-256),
    },
    panels: (Array.isArray(raw.panels) ? raw.panels : []).slice(0, 64).map((entry, i) => ({
      id: str(entry?.id) || `panel-${i + 1}`,
      editorType: (WORKSPACES_CATALOGUE.editorTypes as readonly string[]).includes(
        entry?.editorType ?? '',
      )
        ? (entry?.editorType as BlenderEditorType)
        : 'viewport3d',
      revision: Math.max(0, Math.round(num(entry?.revision, 0))),
      lastSeenAt: num(entry?.lastSeenAt, 0),
    })),
    revision: Math.max(1, Math.round(num(raw.revision, 1))),
    layoutVersion: Math.max(1, Math.round(num(raw.layoutVersion, 1))),
    lastSavedAt: num(raw.lastSavedAt, 0),
  };
  document.workspaces = state;
  return state;
}

export function activeWorkspace(state: BlenderWorkspaces): BlenderWorkspace {
  return (
    state.workspaces.find((w) => w.id === state.activeWorkspaceId) ??
    (state.workspaces[0] as BlenderWorkspace)
  );
}

/** Properties tabs visible for an object kind (context-sensitive). */
export function propertiesTabsFor(kind: BlenderObjectKind | undefined): string[] {
  const base = ['tool', 'render', 'output', 'viewLayer', 'scene', 'world', 'object'];
  if (!kind) return base;
  if (kind === 'camera' || kind === 'light' || kind === 'speaker' || kind === 'empty') {
    return [...base, 'constraints', 'data'];
  }
  return [
    ...base,
    'modifiers',
    'particles',
    'physics',
    'constraints',
    'data',
    'material',
    'texture',
  ];
}

/** Fuzzy subsequence score; -1 when the query does not match. */
export function fuzzyScore(query: string, target: string): number {
  const q = query.toLowerCase();
  const t = target.toLowerCase();
  if (!q) return 0;
  let score = 0;
  let ti = 0;
  let streak = 0;
  for (const ch of q) {
    let found = -1;
    for (let i = ti; i < t.length; i += 1) {
      if (t[i] === ch) {
        found = i;
        break;
      }
    }
    if (found === -1) return -1;
    streak = found === ti && ti > 0 ? streak + 1 : 0;
    score += 1 + streak * 2 + (found === 0 || t[found - 1] === ' ' ? 3 : 0);
    ti = found + 1;
  }
  return score;
}

export function searchMenus(
  query: string,
  kind?: 'operator' | 'menu' | 'node',
): (SearchEntry & { score: number })[] {
  return SEARCH_CATALOGUE.filter((entry) => !kind || entry.kind === kind)
    .map((entry) => ({
      ...entry,
      score: Math.max(fuzzyScore(query, entry.label), fuzzyScore(query, entry.id)),
    }))
    .filter((entry) => entry.score >= 0)
    .sort((a, b) => b.score - a.score || a.label.localeCompare(b.label))
    .slice(0, 20);
}

export function tooltipFor(
  state: BlenderWorkspaces,
  id: string,
): { label: string; description: string; shortcut: string; python: string } | null {
  if (!state.preferences.tooltips) return null;
  const entry = SEARCH_CATALOGUE.find((candidate) => candidate.id === id);
  if (!entry) return null;
  return {
    label: entry.label,
    description: entry.description,
    shortcut: entry.shortcut,
    python:
      state.preferences.pythonTooltips || state.preferences.developerExtras ? entry.python : '',
  };
}

export function exportTheme(state: BlenderWorkspaces, format: 'json' | 'xml'): string {
  if (format === 'json') {
    return JSON.stringify({ name: state.theme.name, colors: state.theme.colors }, null, 2);
  }
  const rows = Object.entries(state.theme.colors)
    .map(([key, value]) => `  <color key="${key}" value="${value}"/>`)
    .join('\n');
  return `<theme name="${state.theme.name}">\n${rows}\n</theme>`;
}

export function importTheme(
  state: BlenderWorkspaces,
  source: string,
): { ok: boolean; errors: string[]; applied: number } {
  const errors: string[] = [];
  let colors: Record<string, string> = {};
  let name = 'custom';
  const trimmed = source.trim();
  try {
    if (trimmed.startsWith('<')) {
      name = /<theme[^>]*name="([^"]+)"/.exec(trimmed)?.[1] ?? 'custom';
      for (const match of trimmed.matchAll(/<color\s+key="([^"]+)"\s+value="([^"]+)"\s*\/>/g)) {
        if (match[1] && match[2]) colors[match[1]] = match[2];
      }
      if (!Object.keys(colors).length) errors.push('no <color> entries found');
    } else {
      const parsed = JSON.parse(trimmed) as { name?: unknown; colors?: unknown };
      name = str(parsed.name) || 'custom';
      if (parsed.colors && typeof parsed.colors === 'object') {
        colors = parsed.colors as Record<string, string>;
      } else {
        errors.push('missing colors object');
      }
    }
  } catch {
    errors.push('theme source is not valid JSON or XML');
  }
  let applied = 0;
  for (const [key, value] of Object.entries(colors).slice(0, 128)) {
    if (typeof value === 'string' && HEX.test(value)) {
      state.theme.colors[key.slice(0, 60)] = value.toLowerCase();
      applied += 1;
    } else {
      errors.push(`invalid colour for ${key}`);
    }
  }
  if (applied > 0) state.theme.name = name.slice(0, 60);
  return { ok: applied > 0 && errors.length === 0, errors, applied };
}

export function applyThemePreset(state: BlenderWorkspaces, preset: string): boolean {
  const colors = THEME_PRESETS[preset];
  if (!colors) return false;
  state.theme = { name: preset, colors: { ...colors } };
  state.preferences.themePreset = preset;
  return true;
}

export function serializeLayout(state: BlenderWorkspaces): string {
  return JSON.stringify({
    layoutVersion: state.layoutVersion,
    activeWorkspaceId: state.activeWorkspaceId,
    workspaces: state.workspaces,
    preferences: state.preferences,
    theme: state.theme,
    quickFavourites: state.quickFavourites,
  });
}

export function restoreLayout(
  document: BlenderSceneDocument,
  source: string,
): { ok: boolean; errors: string[] } {
  try {
    const parsed = JSON.parse(source) as Partial<BlenderWorkspaces>;
    if (!Array.isArray(parsed.workspaces) || !parsed.workspaces.length) {
      return { ok: false, errors: ['layout has no workspaces'] };
    }
    const current = normalizeWorkspaces(document);
    document.workspaces = {
      ...current,
      workspaces: parsed.workspaces,
      activeWorkspaceId: str(parsed.activeWorkspaceId),
      preferences: parsed.preferences ?? current.preferences,
      theme: parsed.theme ?? current.theme,
      quickFavourites: parsed.quickFavourites ?? current.quickFavourites,
      revision: current.revision + 1,
    } as BlenderWorkspaces;
    normalizeWorkspaces(document);
    return { ok: true, errors: [] };
  } catch {
    return { ok: false, errors: ['layout is not valid JSON'] };
  }
}

/** Snapshot the workspace list for layout undo (capped by preference). */
export function pushLayoutHistory(state: BlenderWorkspaces): void {
  state.history.undo.push(
    JSON.stringify({ workspaces: state.workspaces, activeWorkspaceId: state.activeWorkspaceId }),
  );
  const cap = state.preferences.system.undoSteps;
  if (state.history.undo.length > cap) {
    state.history.undo = state.history.undo.slice(-cap);
  }
  state.history.redo = [];
}

export function statusBar(document: BlenderSceneDocument, state: BlenderWorkspaces) {
  let vertices = 0;
  let faces = 0;
  let triangles = 0;
  for (const object of document.objects) {
    if (object.mesh) {
      vertices += object.mesh.vertices.length;
      faces += object.mesh.faces.length;
      triangles += object.mesh.faces.reduce((sum, face) => sum + Math.max(0, face.length - 2), 0);
    }
  }
  return {
    objects: document.objects.length,
    vertices,
    faces,
    triangles,
    activeTool: state.status.activeTool,
    toolHint: `${state.status.activeTool} tool — Q favourites, Z shading, F3 search`,
    jobLabel: state.status.jobLabel,
    jobProgress: state.status.jobProgress,
    memoryBytes: JSON.stringify(document).length,
    version: 'Dockflow 3D (Blender parity)',
    dirty: state.status.dirty,
    saveState: state.status.saveState,
    autosaveAt: state.status.autosaveAt,
    canUndo: state.history.undo.length > 0,
    canRedo: state.history.redo.length > 0,
    revision: state.revision,
    panelCount: state.panels.length,
  };
}

/** Dockflow shell contract contributions of the active workspace. */
export function integrationContract(state: BlenderWorkspaces) {
  const workspace = activeWorkspace(state);
  return {
    panel: 'blender',
    titlebarToolbar: ['workspace.switch', 'area.split', 'layout.undo', 'layout.redo', 'file.save'],
    contextMenuTargets: workspace.areas.map((area) => `blender-area:${area.type}`),
    omnibarCommands: SEARCH_CATALOGUE.filter((e) => e.kind === 'operator').map(
      (e) => `blender.${e.id}`,
    ),
    sidebarSections: [
      'workspaces',
      'scripting',
      'tracking',
      'sequencer',
      'rendering',
      'greasePencil',
      'animation',
      'properties',
    ],
    activeWorkspace: workspace.name,
    editorTypesInUse: [...new Set(workspace.areas.map((area) => area.type))],
  };
}

export function workspacesReadout(document: BlenderSceneDocument, query = '', activeObjectId = '') {
  const state = normalizeWorkspaces(document);
  const workspace = activeWorkspace(state);
  const activeObject =
    document.objects.find((object) => object.id === activeObjectId) ?? document.objects[0];
  return {
    workspaceCount: state.workspaces.length,
    builtinCount: state.workspaces.filter((w) => w.builtin).length,
    activeWorkspace: workspace.name,
    activeWorkspaceId: workspace.id,
    areaCount: workspace.areas.length,
    editorTypes: workspace.areas.map((area) => area.type),
    propertiesTabs: propertiesTabsFor(activeObject?.kind),
    activePropertiesTab: workspace.propertiesTab,
    themeName: state.theme.name,
    themeColorCount: Object.keys(state.theme.colors).length,
    studioLightCount: state.studioLights.length,
    favourites: state.quickFavourites[state.favouritesMode] ?? [],
    favouritesMode: state.favouritesMode,
    search: searchMenus(query),
    pies: Object.entries(PIE_MENUS).map(([id, pie]) => ({
      id,
      label: pie.label,
      shortcut: pie.shortcut,
      itemCount: pie.items.length,
    })),
    status: statusBar(document, state),
    integration: integrationContract(state),
    revision: state.revision,
  };
}

/**
 * Viewport pixel-ratio multiplier from preferences (stock 1 = the
 * old fixed min(devicePixelRatio, 2) cap, scaled by this factor).
 */
export function blenderResolutionScale(prefs: BlenderWorkspacePreferences): number {
  const value = prefs.resolutionScale;
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(4, Math.max(0.25, value))
    : 1;
}

/** Transform gizmo visibility from preferences (stock shown). */
export function blenderShowGizmos(prefs: BlenderWorkspacePreferences): boolean {
  return prefs.viewport?.showGizmos !== false;
}

/* settings-dead-b2: viewport/input/navigation/colour prefs wired. */

/** Pixel-ratio cap from viewport quality (stock high = 2) × resolutionScale. */
export function blenderPixelRatio(prefs: BlenderWorkspacePreferences, dpr: number): number {
  const cap = prefs.viewport?.quality === 'low' ? 1 : prefs.viewport?.quality === 'medium' ? 1.5 : 2;
  const cap =
    prefs.viewport?.quality === 'low' ? 1 : prefs.viewport?.quality === 'medium' ? 1.5 : 2;
  return Math.min(dpr || 1, cap) * blenderResolutionScale(prefs);
}

/** Overlay line/point size scale (stock lineWidth 1). */
export function blenderLineWidth(prefs: BlenderWorkspacePreferences): number {
  const value = prefs.lineWidth;
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(4, Math.max(0.5, value))
    : 1;
}

/** Viewport host font size px (stock 11). */
export function blenderFontSize(prefs: BlenderWorkspacePreferences): number {
  const value = prefs.fontSize;
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(24, Math.max(8, value))
    : 11;
}

/** Sculpt/lasso sample spacing scale from drag threshold (stock 3px). */
export function blenderDragThresholdScale(prefs: BlenderWorkspacePreferences): number {
  const value = prefs.input?.dragThreshold;
  return typeof value === 'number' && value > 0 ? Math.min(10, Math.max(0.25, value / 3)) : 1;
}

/** Sculpt dab pressure: tablet pressure off forces full pressure. */
export function blenderDabPressure(
  prefs: BlenderWorkspacePreferences,
  eventPressure: number,
): number {
  if (prefs.input?.tabletPressure === false) return 1;
  return eventPressure > 0 ? eventPressure : 1;
}

export function blenderZoomToMouse(prefs: BlenderWorkspacePreferences): boolean {
  return prefs.navigation?.zoomToMouse !== false;
}

/** Orbit style: trackball frees panning + faster rotate; turntable stock. */
export function blenderOrbitStyle(prefs: BlenderWorkspacePreferences): {
  screenSpacePanning: boolean;
  rotateSpeed: number;
} {
  return prefs.navigation?.orbitStyle === 'trackball'
    ? { screenSpacePanning: true, rotateSpeed: 1.4 }
    : { screenSpacePanning: false, rotateSpeed: 1 };
}

/** Tone exposure from colour management (stock exposure 0, gamma 1 = 1). */
export function blenderToneExposure(prefs: BlenderWorkspacePreferences): number {
  const exposure = prefs.colourManagement?.exposure ?? 0;
  const gamma = prefs.colourManagement?.gamma ?? 1;
  const value = 2 ** exposure * (gamma > 0 ? gamma : 1);
  return Number.isFinite(value) ? Math.min(8, Math.max(0.125, value)) : 1;
}

/** Hemisphere intensity per studio light (stock studio-city = 1.2). */
export function blenderStudioLightIntensity(prefs: BlenderWorkspacePreferences): number {
  switch (prefs.lights?.studioLight) {
    case 'studio-forest':
      return 1.0;
    case 'studio-sunset':
      return 1.45;
    default:
      return 1.2;
  }
}
