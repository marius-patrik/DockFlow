import type { BlenderAddon } from '../scene-types';

export const SCRIPTING_CATALOGUE = {
  operators: [
    'addText',
    'deleteText',
    'updateText',
    'runText',
    'runConsole',
    'insertTemplate',
    'findReplace',
    'toggleTrust',
    'toggleAutoRun',
    'installAddon',
    'toggleAddon',
    'removeAddon',
    'validateExtension',
    'addRepository',
    'fireHandler',
    'tickTimers',
    'nodeWrangler',
    'registerDriverFunction',
    'evaluateDriverFunction',
    'headlessRun',
    'clearLog',
  ] as const,
  handlerEvents: [
    'loadPre',
    'loadPost',
    'savePre',
    'savePost',
    'frameChangePre',
    'frameChangePost',
    'renderPre',
    'renderPost',
    'depsgraphUpdatePost',
    'undoPost',
    'redoPost',
  ] as const,
  addonCategories: [
    '3D View',
    'Add Mesh',
    'Animation',
    'Compositing',
    'Development',
    'Import-Export',
    'Material',
    'Mesh',
    'Node',
    'Object',
    'Render',
    'Rigging',
    'System',
    'UV',
  ] as const,
  extensionPermissions: ['files', 'network', 'clipboard', 'camera', 'microphone'] as const,
  extensionPlatforms: ['windows-x64', 'macos-arm64', 'macos-x64', 'linux-x64'] as const,
  templates: [
    'operator',
    'panel',
    'addon',
    'driverFunction',
    'customNode',
    'gizmo',
    'keymap',
  ] as const,
  nodeWranglerOps: [
    'previewNode',
    'frameSelected',
    'mixInsert',
    'lazyConnect',
    'reloadImages',
    'cycleBlendType',
    'textureSetup',
  ] as const,
};

export const BUNDLED_ADDONS: [string, string, string][] = [
  ['rigify', 'Rigify', 'Rigging'],
  ['node_wrangler', 'Node Wrangler', 'Node'],
  ['loop_tools', 'LoopTools', 'Mesh'],
  ['bool_tool', 'Bool Tool', 'Object'],
  ['extra_objects', 'Extra Objects', 'Add Mesh'],
  ['extra_curves', 'Extra Curves', 'Add Mesh'],
  ['sapling_tree_gen', 'Sapling Tree Gen', 'Add Mesh'],
  ['ant_landscape', 'A.N.T. Landscape', 'Add Mesh'],
  ['ivy_gen', 'IvyGen', 'Add Mesh'],
  ['cell_fracture', 'Cell Fracture', 'Object'],
  ['real_snow', 'Real Snow', 'Object'],
  ['dynamic_sky', 'Dynamic Sky', 'Lighting'],
  ['sun_position', 'Sun Position', 'Lighting'],
  ['measure_it', 'MeasureIt', '3D View'],
  ['print_3d_toolbox', '3D Print Toolbox', 'Mesh'],
  ['import_images_as_planes', 'Import Images as Planes', 'Import-Export'],
  ['copy_attributes', 'Copy Attributes Menu', 'Object'],
  ['edit_mesh_tools', 'Edit Mesh Tools', 'Mesh'],
  ['modifier_tools', 'Modifier Tools', 'Object'],
  ['copy_global_transform', 'Animation: Copy Global Transform', 'Animation'],
  ['corrective_shape_keys', 'Corrective Shape Keys', 'Animation'],
  ['simplify_fcurves', 'Simplify F-Curves', 'Animation'],
  ['turnaround_camera', 'Turnaround Camera', 'Animation'],
  ['stored_views', 'Stored Views', '3D View'],
  ['screencast_keys', 'Screencast Keys', '3D View'],
  ['material_library', 'Material Library', 'Material'],
  ['light_manager', 'Light Manager', 'Lighting'],
];

export interface ApiDocEntry {
  path: string;
  kind: string;
  description: string;
  example: string;
}

export const API_DOCS: ApiDocEntry[] = [
  {
    path: 'bpy.data.objects',
    kind: 'collection',
    description: 'All objects in the file, lookup by name.',
    example: 'bpy.data.objects["Cube"].location',
  },
  {
    path: 'bpy.data.materials',
    kind: 'collection',
    description: 'Material data-blocks.',
    example: 'len(bpy.data.materials)',
  },
  {
    path: 'bpy.data.texts',
    kind: 'collection',
    description: 'Text data-blocks (scripts).',
    example: 'bpy.data.texts[0].name',
  },
  {
    path: 'bpy.context.scene',
    kind: 'context',
    description: 'Active scene: frame_current, frame_start, frame_end.',
    example: 'bpy.context.scene.frame_current = 10',
  },
  {
    path: 'bpy.context.active_object',
    kind: 'context',
    description: 'The active object or None.',
    example: 'bpy.context.active_object.name',
  },
  {
    path: 'bpy.context.selected_objects',
    kind: 'context',
    description: 'Currently selected objects.',
    example: '[o.name for o in bpy.context.selected_objects]',
  },
  {
    path: 'bpy.context.mode',
    kind: 'context',
    description: 'Current mode, e.g. OBJECT.',
    example: 'bpy.context.mode',
  },
  {
    path: 'bpy.ops.mesh.primitive_cube_add',
    kind: 'operator',
    description: 'Add a cube primitive (location, scale kwargs).',
    example: 'bpy.ops.mesh.primitive_cube_add(location=(0, 0, 1))',
  },
  {
    path: 'bpy.ops.mesh.primitive_uv_sphere_add',
    kind: 'operator',
    description: 'Add a UV sphere primitive.',
    example: 'bpy.ops.mesh.primitive_uv_sphere_add(radius=2)',
  },
  {
    path: 'bpy.ops.object.delete',
    kind: 'operator',
    description: 'Delete selected objects.',
    example: 'bpy.ops.object.delete()',
  },
  {
    path: 'bpy.ops.object.select_all',
    kind: 'operator',
    description: 'Select or deselect all objects (action SELECT/DESELECT).',
    example: 'bpy.ops.object.select_all(action="SELECT")',
  },
  {
    path: 'bpy.ops.object.duplicate',
    kind: 'operator',
    description: 'Duplicate selected objects.',
    example: 'bpy.ops.object.duplicate()',
  },
  {
    path: 'bpy.ops.transform.translate',
    kind: 'operator',
    description: 'Translate selected objects by value=(x, y, z).',
    example: 'bpy.ops.transform.translate(value=(1, 0, 0))',
  },
  {
    path: 'bpy.types.Operator',
    kind: 'type',
    description: 'Base class for script operators (bl_idname, poll, execute).',
    example: 'class OT_x(bpy.types.Operator): ...',
  },
  {
    path: 'bpy.types.Panel',
    kind: 'type',
    description: 'Base class for sidebar panels.',
    example: 'class PT_x(bpy.types.Panel): ...',
  },
  {
    path: 'bpy.props.FloatProperty',
    kind: 'property',
    description: 'Float property definition with default/min/max.',
    example: 'bpy.props.FloatProperty(default=0.5, min=0, max=1)',
  },
  {
    path: 'bpy.props.EnumProperty',
    kind: 'property',
    description: 'Enum property definition with items.',
    example: 'bpy.props.EnumProperty(items=[("A", "A", "")])',
  },
  {
    path: 'bpy.utils.register_class',
    kind: 'utility',
    description: 'Register an operator/panel/menu class.',
    example: 'bpy.utils.register_class(OT_x)',
  },
  {
    path: 'bpy.utils.unregister_class',
    kind: 'utility',
    description: 'Unregister a previously registered class.',
    example: 'bpy.utils.unregister_class(OT_x)',
  },
  {
    path: 'bpy.app.version',
    kind: 'app',
    description: 'Dockflow 3D API version tuple.',
    example: 'bpy.app.version',
  },
  {
    path: 'bpy.app.handlers',
    kind: 'app',
    description: 'App handler lists (frame_change_post, ...).',
    example: 'bpy.app.handlers.frame_change_post.append(fn)',
  },
  {
    path: 'bpy.app.timers.register',
    kind: 'app',
    description: 'Register a timer callback.',
    example: 'bpy.app.timers.register(fn, first_interval=1.0)',
  },
  {
    path: 'bpy.app.driver_namespace',
    kind: 'app',
    description: 'Driver custom function namespace.',
    example: 'bpy.app.driver_namespace["wave"] = wave',
  },
  {
    path: 'bpy.path.abspath',
    kind: 'path',
    description: 'Resolve a // relative path against the scene file.',
    example: 'bpy.path.abspath("//textures")',
  },
  {
    path: 'bpy.path.basename',
    kind: 'path',
    description: 'File name part of a path.',
    example: 'bpy.path.basename("//a/b.png")',
  },
];

export interface ManifestResult {
  ok: boolean;
  errors: string[];
  addon: BlenderAddon | null;
}

export interface HighlightToken {
  text: string;
  kind: 'keyword' | 'string' | 'number' | 'comment' | 'name' | 'plain';
}
