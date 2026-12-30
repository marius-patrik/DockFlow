/** Part 1 of 4 — split from ../scripting.ts; entry re-exports all parts. */

import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type {
  BlenderAddon,
  BlenderRegisteredClass,
  BlenderSceneDocument,
  BlenderScripting,
  BlenderScriptText,
} from '../scene-types';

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

let counter = 0;
export const scriptingId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${counter++}`;
export const clamp = (v: number, lo: number, hi: number) =>
  Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo;
export const num = (v: unknown, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;
export const str = (v: unknown, fallback = '') =>
  typeof v === 'string' ? v.slice(0, 500) : fallback;

export function bundledAddons(): BlenderAddon[] {
  return BUNDLED_ADDONS.map(([id, name, category]) => ({
    id,
    name,
    version: '1.0.0',
    category,
    description: `Bundled ${name} add-on (parity catalogue).`,
    enabled: id === 'node_wrangler',
    bundled: true,
    repository: 'bundled',
    preferences: {},
  }));
}

export function defaultScripting(): BlenderScripting {
  return {
    texts: [
      {
        id: 'text-welcome',
        name: 'welcome.py',
        source: 'import bpy\n\nfor obj in bpy.data.objects:\n    print(obj.name, obj.location)\n',
        autoRun: false,
        trusted: true,
        registered: false,
      },
    ],
    activeTextId: 'text-welcome',
    frameCurrent: 1,
    registered: [],
    handlers: [],
    timers: [],
    keymaps: [],
    addons: bundledAddons(),
    repositories: [
      {
        id: 'extensions-blender-org',
        name: 'extensions.blender.org',
        url: 'https://extensions.blender.org/api/v1/extensions',
        index: [],
      },
    ],
    driverFunctions: [],
    customProperties: {},
    consoleHistory: [],
    consoleVars: {},
    trust: { autoRunEnabled: false, runOnLoad: false, trustedTextIds: ['text-welcome'] },
    limits: { maxSteps: 200000, maxOutputLines: 500, timeoutMs: 5000 },
    infoLog: [],
    jobs: [],
  };
}

export function normalizeText(raw: Partial<BlenderScriptText>, index: number): BlenderScriptText {
  return {
    id: str(raw.id) || `text-${index + 1}`,
    name: str(raw.name) || `Text.${String(index + 1).padStart(3, '0')}`,
    source: typeof raw.source === 'string' ? raw.source.slice(0, 200000) : '',
    autoRun: raw.autoRun === true,
    trusted: raw.trusted === true,
    registered: raw.registered === true,
  };
}

export function normalizeAddon(raw: Partial<BlenderAddon>, index: number): BlenderAddon {
  const preferences: BlenderAddon['preferences'] = {};
  if (raw.preferences && typeof raw.preferences === 'object')
    for (const [key, value] of Object.entries(raw.preferences).slice(0, 64))
      if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean')
        preferences[key.slice(0, 100)] = value;
  return {
    id: str(raw.id) || `addon-${index + 1}`,
    name: str(raw.name) || `Add-on ${index + 1}`,
    version: str(raw.version) || '0.1.0',
    category: str(raw.category) || 'System',
    description: str(raw.description),
    enabled: raw.enabled === true,
    bundled: raw.bundled === true,
    repository: str(raw.repository),
    preferences,
  };
}

/** Junk-tolerant, identity-stable normalisation. */
export function normalizeScripting(document: BlenderSceneDocument): BlenderScripting {
  const raw = (document.scripting ?? {}) as Partial<BlenderScripting>;
  const base = defaultScripting();
  const scripting: BlenderScripting = {
    texts: (Array.isArray(raw.texts) ? raw.texts : base.texts).slice(0, 256).map(normalizeText),
    activeTextId: str(raw.activeTextId),
    frameCurrent: Math.round(num(raw.frameCurrent, 1)),
    registered: (Array.isArray(raw.registered) ? raw.registered : [])
      .slice(0, 512)
      .map((entry, i) => ({
        id: str(entry?.id) || `class-${i + 1}`,
        kind: (['operator', 'panel', 'menu', 'uiList', 'propertyGroup', 'gizmoGroup'].includes(
          entry?.kind,
        )
          ? entry.kind
          : 'operator') as BlenderRegisteredClass['kind'],
        name: str(entry?.name) || `script.class_${i + 1}`,
        label: str(entry?.label),
        region: str(entry?.region) || 'WINDOW',
        properties: (Array.isArray(entry?.properties) ? entry.properties : []).slice(0, 128),
        poll: str(entry?.poll),
        sourceTextId: str(entry?.sourceTextId),
      })),
    handlers: (Array.isArray(raw.handlers) ? raw.handlers : []).slice(0, 256).map((h, i) => ({
      id: str(h?.id) || `handler-${i + 1}`,
      event: str(h?.event) || 'frameChangePost',
      textId: str(h?.textId),
      functionName: str(h?.functionName),
      persistent: h?.persistent === true,
    })),
    timers: (Array.isArray(raw.timers) ? raw.timers : []).slice(0, 256).map((t, i) => ({
      id: str(t?.id) || `timer-${i + 1}`,
      textId: str(t?.textId),
      functionName: str(t?.functionName),
      intervalSeconds: clamp(num(t?.intervalSeconds, 1), 0.01, 86400),
      nextRunAt: num(t?.nextRunAt, 0),
      repeat: t?.repeat === true,
    })),
    keymaps: (Array.isArray(raw.keymaps) ? raw.keymaps : []).slice(0, 128).map((k, i) => ({
      id: str(k?.id) || `keymap-${i + 1}`,
      name: str(k?.name) || '3D View',
      spaceType: str(k?.spaceType) || 'VIEW_3D',
      bindings: (Array.isArray(k?.bindings) ? k.bindings : []).slice(0, 512).map((b) => ({
        type: str(b?.type) || 'A',
        value: str(b?.value) || 'PRESS',
        operator: str(b?.operator),
      })),
    })),
    addons: (Array.isArray(raw.addons) && raw.addons.length ? raw.addons : base.addons)
      .slice(0, 512)
      .map(normalizeAddon),
    repositories: (Array.isArray(raw.repositories) ? raw.repositories : base.repositories)
      .slice(0, 32)
      .map((r, i) => ({
        id: str(r?.id) || `repo-${i + 1}`,
        name: str(r?.name) || `Repository ${i + 1}`,
        url: str(r?.url),
        index: (Array.isArray(r?.index) ? r.index : []).slice(0, 1024).map((e) => ({
          id: str(e?.id),
          version: str(e?.version),
        })),
      })),
    driverFunctions: (Array.isArray(raw.driverFunctions) ? raw.driverFunctions : [])
      .slice(0, 256)
      .map((d) => ({ name: str(d?.name), expression: str(d?.expression) }))
      .filter((d) => d.name),
    customProperties:
      raw.customProperties && typeof raw.customProperties === 'object' ? raw.customProperties : {},
    consoleHistory: (Array.isArray(raw.consoleHistory) ? raw.consoleHistory : [])
      .slice(-200)
      .map((entry) => str(entry)),
    consoleVars: raw.consoleVars && typeof raw.consoleVars === 'object' ? raw.consoleVars : {},
    trust: {
      autoRunEnabled: raw.trust?.autoRunEnabled === true,
      runOnLoad: raw.trust?.runOnLoad === true,
      trustedTextIds: (Array.isArray(raw.trust?.trustedTextIds) ? raw.trust.trustedTextIds : [])
        .slice(0, 256)
        .map((id) => str(id)),
    },
    limits: {
      maxSteps: Math.round(clamp(num(raw.limits?.maxSteps, base.limits.maxSteps), 1000, 5000000)),
      maxOutputLines: Math.round(clamp(num(raw.limits?.maxOutputLines, 500), 10, 10000)),
      timeoutMs: Math.round(clamp(num(raw.limits?.timeoutMs, 5000), 100, 60000)),
    },
    infoLog: (Array.isArray(raw.infoLog) ? raw.infoLog : []).slice(-500).map((entry) => ({
      at: num(entry?.at, 0),
      level: (['info', 'warning', 'error'].includes(entry?.level) ? entry.level : 'info') as
        | 'info'
        | 'warning'
        | 'error',
      message: str(entry?.message),
    })),
    jobs: (Array.isArray(raw.jobs) ? raw.jobs : []).slice(-100).map((job, i) => ({
      id: str(job?.id) || `job-${i + 1}`,
      textId: str(job?.textId),
      status: job?.status === 'error' ? ('error' as const) : ('done' as const),
      startedAt: num(job?.startedAt, 0),
      finishedAt: num(job?.finishedAt, 0),
      log: (Array.isArray(job?.log) ? job.log : []).slice(0, 500).map((line) => str(line)),
      error: str(job?.error),
    })),
  };
  if (!scripting.texts.some((text) => text.id === scripting.activeTextId))
    scripting.activeTextId = scripting.texts[0]?.id ?? '';
  // Identity-stable: mutate the existing object so held references
  // (panel view model, operator locals) stay valid across calls.
  const target = (document.scripting ?? {}) as BlenderScripting;
  Object.assign(target, scripting);
  document.scripting = target;
  return target;
}

export function logScript(
  scripting: BlenderScripting,
  level: 'info' | 'warning' | 'error',
  message: string,
): void {
  scripting.infoLog = [
    ...scripting.infoLog.slice(-499),
    { at: Date.now(), level, message: message.slice(0, 2000) },
  ];
}

export function scriptTemplate(kind: string): { name: string; source: string } {
  switch (kind) {
    case 'panel':
      return {
        name: 'panel_template.py',
        source:
          'import bpy\n\n\nclass VIEW3D_PT_hello(bpy.types.Panel):\n    bl_label = "Hello Panel"\n    bl_idname = "VIEW3D_PT_hello"\n    bl_space_type = "VIEW_3D"\n    bl_region_type = "UI"\n\n    def draw(self, context):\n        print("drawing", self.bl_label)\n\n\nbpy.utils.register_class(VIEW3D_PT_hello)\n',
      };
    case 'addon':
      return {
        name: 'addon_template.py',
        source:
          'bl_info = {\n    "name": "My Add-on",\n    "author": "Dockflow",\n    "version": (1, 0, 0),\n    "blender": (4, 2, 0),\n    "category": "Object",\n}\n\nimport bpy\n\n\ndef register():\n    print("registered", bl_info["name"])\n\n\ndef unregister():\n    print("unregistered", bl_info["name"])\n\n\nregister()\n',
      };
    case 'driverFunction':
      return {
        name: 'driver_template.py',
        source:
          'import bpy\nimport math\n\n\ndef wave(frame, amplitude=1.0):\n    return amplitude * math.sin(frame * 0.1)\n\n\nbpy.app.driver_namespace["wave"] = wave\nprint(wave(10))\n',
      };
    case 'customNode':
      return {
        name: 'custom_node_template.py',
        source:
          'import bpy\n\n\nclass MyCustomNode(bpy.types.Node):\n    bl_idname = "MyCustomNode"\n    bl_label = "My Custom Node"\n    strength = bpy.props.FloatProperty(name="Strength", default=0.5, min=0.0, max=1.0)\n\n\nbpy.utils.register_class(MyCustomNode)\n',
      };
    case 'gizmo':
      return {
        name: 'gizmo_template.py',
        source:
          'import bpy\n\n\nclass VIEW3D_GGT_hello(bpy.types.GizmoGroup):\n    bl_idname = "VIEW3D_GGT_hello"\n    bl_label = "Hello Gizmo"\n    bl_space_type = "VIEW_3D"\n    bl_region_type = "WINDOW"\n\n\nbpy.utils.register_class(VIEW3D_GGT_hello)\n',
      };
    case 'keymap':
      return {
        name: 'keymap_template.py',
        source:
          'import bpy\n\nkm = bpy.context.window_manager.keyconfigs.addon.keymaps.new(name="3D View", space_type="VIEW_3D")\nkmi = km.keymap_items.new("object.simple_operator", type="F", value="PRESS")\nprint("bound", kmi.type, "to", kmi.idname)\n',
      };
    default:
      return {
        name: 'operator_template.py',
        source:
          'import bpy\n\n\nclass OBJECT_OT_simple_operator(bpy.types.Operator):\n    bl_idname = "object.simple_operator"\n    bl_label = "Simple Operator"\n    bl_options = {"REGISTER", "UNDO"}\n    amount = bpy.props.FloatProperty(name="Amount", default=1.0, min=0.0, max=10.0)\n\n    @classmethod\n    def poll(cls, context):\n        return context.active_object is not None\n\n    def execute(self, context):\n        context.active_object.location[2] += self.amount\n        return {"FINISHED"}\n\n\nbpy.utils.register_class(OBJECT_OT_simple_operator)\n',
      };
  }
}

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

export function searchApiDocs(query: string): ApiDocEntry[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return API_DOCS;
  return API_DOCS.filter(
    (entry) =>
      entry.path.toLowerCase().includes(needle) ||
      entry.description.toLowerCase().includes(needle) ||
      entry.kind.includes(needle),
  );
}

export function searchAddons(
  scripting: BlenderScripting,
  query: string,
  category = '',
): BlenderAddon[] {
  const needle = query.trim().toLowerCase();
  return scripting.addons.filter(
    (addon) =>
      (!category || addon.category === category) &&
      (!needle ||
        addon.name.toLowerCase().includes(needle) ||
        addon.id.includes(needle) ||
        addon.description.toLowerCase().includes(needle)),
  );
}

export interface ManifestResult {
  ok: boolean;
  errors: string[];
  addon: BlenderAddon | null;
}

/** Validate an add-on / extension manifest (JSON text). */
export function validateManifest(source: string): ManifestResult {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(source) as Record<string, unknown>;
  } catch (error) {
    ignoreCaughtError(
      'parse blender addon manifest',
      error,
      'invalid JSON is reported to the user in the errors list',
    );
    return { ok: false, errors: ['manifest is not valid JSON'], addon: null };
  }
  const errors: string[] = [];
  const id = str(parsed.id);
  if (!/^[a-z][a-z0-9_]*$/.test(id)) errors.push('id must be lowercase snake_case');
  const version = str(parsed.version);
  if (!/^\d+\.\d+\.\d+$/.test(version)) errors.push('version must be semver x.y.z');
  if (!str(parsed.name)) errors.push('name is required');
  const permissions = Array.isArray(parsed.permissions) ? parsed.permissions.map(String) : [];
  for (const permission of permissions)
    if (!(SCRIPTING_CATALOGUE.extensionPermissions as readonly string[]).includes(permission))
      errors.push(`unknown permission ${permission}`);
  const platforms = Array.isArray(parsed.platforms) ? parsed.platforms.map(String) : [];
  for (const platform of platforms)
    if (!(SCRIPTING_CATALOGUE.extensionPlatforms as readonly string[]).includes(platform))
      errors.push(`unknown platform ${platform}`);
  if (errors.length) return { ok: false, errors, addon: null };
  return {
    ok: true,
    errors: [],
    addon: {
      id,
      name: str(parsed.name),
      version,
      category: str(parsed.category) || 'System',
      description: str(parsed.description),
      enabled: false,
      bundled: false,
      repository: str(parsed.repository) || 'local',
      preferences: {},
    },
  };
}

export interface HighlightToken {
  text: string;
  kind: 'keyword' | 'string' | 'number' | 'comment' | 'name' | 'plain';
}
