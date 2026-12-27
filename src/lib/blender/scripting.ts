import type {
  BlenderAddon,
  BlenderObject,
  BlenderRegisteredClass,
  BlenderSceneDocument,
  BlenderScripting,
  BlenderScriptProperty,
  BlenderScriptText,
  BlenderScriptValue,
} from './scene-types';
import {
  Environment,
  Interpreter,
  isScriptClass,
  isScriptClosure,
  MATH_MODULE,
  ScriptError,
  ScriptFacade,
  type ScriptRuntimeValue,
  scriptBuiltins,
  scriptRepr,
  scriptStr,
  toScriptValue,
} from './scripting-interpreter';

/** Scripting & add-ons engine (slice 36, §18): pure, shared.
 * Text data-blocks, sandboxed `bpy`-facade execution, class/handler/
 * timer/keymap registry, add-on + extension management, templates,
 * API docs search, Node Wrangler core. Execution is server-side via
 * blender.scriptingOperator; the panel only renders state. */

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

const BUNDLED_ADDONS: [string, string, string][] = [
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
const clamp = (v: number, lo: number, hi: number) =>
  Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo;
const num = (v: unknown, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;
const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v.slice(0, 500) : fallback);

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

function normalizeText(raw: Partial<BlenderScriptText>, index: number): BlenderScriptText {
  return {
    id: str(raw.id) || `text-${index + 1}`,
    name: str(raw.name) || `Text.${String(index + 1).padStart(3, '0')}`,
    source: typeof raw.source === 'string' ? raw.source.slice(0, 200000) : '',
    autoRun: raw.autoRun === true,
    trusted: raw.trusted === true,
    registered: raw.registered === true,
  };
}

function normalizeAddon(raw: Partial<BlenderAddon>, index: number): BlenderAddon {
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
  } catch {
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

const KEYWORDS = new Set([
  'import',
  'from',
  'def',
  'class',
  'return',
  'if',
  'elif',
  'else',
  'for',
  'while',
  'in',
  'and',
  'or',
  'not',
  'True',
  'False',
  'None',
  'pass',
  'break',
  'continue',
  'lambda',
  'as',
  'with',
  'try',
  'except',
  'finally',
  'raise',
  'global',
]);

export function highlightScript(source: string): HighlightToken[] {
  const tokens: HighlightToken[] = [];
  const pattern =
    /(#[^\n]*)|(f?"(?:[^"\\]|\\.)*"|f?'(?:[^'\\]|\\.)*')|(\b\d+(?:\.\d+)?\b)|([A-Za-z_][A-Za-z0-9_]*)|(\s+|.)/g;
  for (let match = pattern.exec(source); match; match = pattern.exec(source)) {
    const [, comment, string, number, name] = match;
    tokens.push({
      text: match[0],
      kind: comment
        ? 'comment'
        : string
          ? 'string'
          : number
            ? 'number'
            : name
              ? KEYWORDS.has(name)
                ? 'keyword'
                : 'name'
              : 'plain',
    });
  }
  return tokens;
}

export function findReplaceScript(
  source: string,
  find: string,
  replace: string,
): { source: string; count: number } {
  if (!find) return { source, count: 0 };
  const parts = source.split(find);
  return { source: parts.join(replace), count: parts.length - 1 };
}

interface ScriptRuntime {
  document: BlenderSceneDocument;
  scripting: BlenderScripting;
  selected: Set<string>;
  activeId: string;
  mode: string;
  currentTextId: string;
  depth: number;
  closures: Map<string, ScriptRuntimeValue>;
}

const builtinValue = (
  fn: (
    args: ScriptRuntimeValue[],
    kwargs: Record<string, ScriptRuntimeValue>,
  ) => ScriptRuntimeValue,
): ScriptRuntimeValue => ({ __builtin: fn });

function asVec3(value: ScriptRuntimeValue | undefined): [number, number, number] | null {
  if (value instanceof ScriptFacade) {
    const items = value.get('__items__');
    if (Array.isArray(items)) return asVec3(items);
    return null;
  }
  if (!Array.isArray(value)) return null;
  const nums = value.map((entry) => (typeof entry === 'number' ? entry : Number.NaN));
  if (nums.some((entry) => !Number.isFinite(entry))) return null;
  return [nums[0] ?? 0, nums[1] ?? 0, nums[2] ?? 0];
}

function vectorFacade(
  read: () => [number, number, number],
  write: (value: [number, number, number]) => void,
): ScriptFacade {
  return new ScriptFacade(
    `Vector (${read().join(', ')})`,
    (name) => {
      const vec = read();
      if (name === '__items__') return [...vec];
      if (name === 'x') return vec[0];
      if (name === 'y') return vec[1];
      if (name === 'z') return vec[2];
      if (name === 'length') return Math.hypot(...vec);
      return undefined;
    },
    (name, value) => {
      const vec = read();
      const index = name === 'x' ? 0 : name === 'y' ? 1 : name === 'z' ? 2 : -1;
      if (index < 0 || typeof value !== 'number') return false;
      const next: [number, number, number] = [...vec];
      (next as number[])[index] = value;
      write(next);
      return true;
    },
    {
      get: (key) => read()[Number(key)],
      set: (key, value) => {
        const vec = read();
        const index = Number(key);
        if (index >= 0 && index < 3 && typeof value === 'number') {
          const next: [number, number, number] = [...vec];
          (next as number[])[index] = value;
          write(next);
        }
      },
    },
  );
}

function objectFacade(runtime: ScriptRuntime, object: BlenderObject): ScriptFacade {
  const props = () => {
    runtime.scripting.customProperties[object.id] ??= {};
    return runtime.scripting.customProperties[object.id] as Record<string, BlenderScriptValue>;
  };
  return new ScriptFacade(
    `Object ${object.name}`,
    (name) => {
      switch (name) {
        case 'name':
          return object.name;
        case 'type':
          return object.kind.toUpperCase();
        case 'location':
          return vectorFacade(
            () => [...object.transform.position] as [number, number, number],
            (value) => {
              object.transform.position = value;
            },
          );
        case 'rotation_euler':
          return vectorFacade(
            () => [...object.transform.rotation] as [number, number, number],
            (value) => {
              object.transform.rotation = value;
            },
          );
        case 'scale':
          return vectorFacade(
            () => [...object.transform.scale] as [number, number, number],
            (value) => {
              object.transform.scale = value;
            },
          );
        case 'hide_viewport':
          return !object.visible;
        case 'select_get':
          return builtinValue(() => runtime.selected.has(object.id));
        case 'select_set':
          return builtinValue((args) => {
            if (args[0] === false) runtime.selected.delete(object.id);
            else runtime.selected.add(object.id);
            return null;
          });
        case 'keys':
          return builtinValue(() => Object.keys(props()));
        default:
          return undefined;
      }
    },
    (name, value) => {
      if (name === 'name' && typeof value === 'string' && value) {
        object.name = value.slice(0, 200);
        return true;
      }
      if (name === 'hide_viewport') {
        object.visible = value !== true;
        return true;
      }
      if (name === 'location' || name === 'rotation_euler' || name === 'scale') {
        const vec = asVec3(value);
        if (!vec) return false;
        if (name === 'location') object.transform.position = vec;
        if (name === 'rotation_euler') object.transform.rotation = vec;
        if (name === 'scale') object.transform.scale = vec;
        return true;
      }
      return false;
    },
    {
      get: (key) => props()[key] as ScriptRuntimeValue | undefined,
      set: (key, value) => {
        const projected = toScriptValue(value);
        if (projected !== undefined) props()[key.slice(0, 100)] = projected;
      },
    },
  );
}

function collectionFacade(
  label: string,
  items: () => { name: string; value: ScriptRuntimeValue }[],
): ScriptFacade {
  return new ScriptFacade(
    label,
    (name) => {
      if (name === '__items__') return items().map((item) => item.value);
      if (name === 'keys') return builtinValue(() => items().map((item) => item.name));
      if (name === 'get')
        return builtinValue((args) => {
          const found = items().find((item) => item.name === scriptStr(args[0] ?? ''));
          return found?.value ?? args[1] ?? null;
        });
      return undefined;
    },
    undefined,
    {
      get: (key) => {
        const numeric = Number(key);
        if (Number.isInteger(numeric) && String(numeric) === key)
          return items()[numeric < 0 ? items().length + numeric : numeric]?.value;
        return items().find((item) => item.name === key)?.value;
      },
      set: () => {},
    },
  );
}

function uniqueObjectName(document: BlenderSceneDocument, base: string): string {
  if (!document.objects.some((object) => object.name === base)) return base;
  for (let i = 1; i < 10000; i++) {
    const candidate = `${base}.${String(i).padStart(3, '0')}`;
    if (!document.objects.some((object) => object.name === candidate)) return candidate;
  }
  return `${base}.${Date.now()}`;
}

function addPrimitive(
  runtime: ScriptRuntime,
  primitive: BlenderObject['primitive'],
  label: string,
  kwargs: Record<string, ScriptRuntimeValue>,
): ScriptRuntimeValue {
  const location = asVec3(kwargs.location) ?? [0, 0, 0];
  const scale = asVec3(kwargs.scale) ?? [1, 1, 1];
  const radius = typeof kwargs.radius === 'number' ? kwargs.radius : null;
  const object: BlenderObject = {
    id: scriptingId('object'),
    name: uniqueObjectName(runtime.document, label),
    kind: 'primitive',
    primitive,
    transform: {
      position: location,
      rotation: asVec3(kwargs.rotation) ?? [0, 0, 0],
      scale: radius ? [radius, radius, radius] : scale,
    },
    color: '#8a8f98',
    visible: true,
  };
  runtime.document.objects.push(object);
  runtime.selected = new Set([object.id]);
  runtime.activeId = object.id;
  return objectFacade(runtime, object);
}

function propertyDefinition(type: BlenderScriptProperty['type']) {
  return builtinValue((_args, kwargs) => {
    const items = Array.isArray(kwargs.items)
      ? kwargs.items.map((item) =>
          Array.isArray(item) ? scriptStr(item[0] ?? '') : scriptStr(item),
        )
      : [];
    const fallback: BlenderScriptValue =
      type === 'bool' ? false : type === 'string' || type === 'enum' ? (items[0] ?? '') : 0;
    const projected = toScriptValue(kwargs.default ?? fallback);
    return {
      __prop: type,
      name: scriptStr(kwargs.name ?? ''),
      default: projected ?? fallback,
      min: typeof kwargs.min === 'number' ? kwargs.min : -1e9,
      max: typeof kwargs.max === 'number' ? kwargs.max : 1e9,
      items,
    };
  });
}

function registerClassValue(runtime: ScriptRuntime, value: ScriptRuntimeValue): string {
  if (!isScriptClass(value)) throw new ScriptError('register_class expects a class', 0);
  const members = value.__class.members;
  const idname = scriptStr(members.bl_idname ?? value.__class.name);
  const kind: BlenderRegisteredClass['kind'] = idname.includes('_PT_')
    ? 'panel'
    : idname.includes('_MT_')
      ? 'menu'
      : idname.includes('_UL_')
        ? 'uiList'
        : idname.includes('_GGT_')
          ? 'gizmoGroup'
          : members.execute
            ? 'operator'
            : 'propertyGroup';
  const properties: BlenderScriptProperty[] = [];
  for (const [name, member] of Object.entries(members)) {
    if (
      typeof member === 'object' &&
      member !== null &&
      !Array.isArray(member) &&
      '__prop' in member
    ) {
      const record = member as Record<string, ScriptRuntimeValue>;
      properties.push({
        name,
        type: scriptStr(record.__prop) as BlenderScriptProperty['type'],
        defaultValue: (record.default ?? null) as BlenderScriptValue,
        min: typeof record.min === 'number' ? record.min : -1e9,
        max: typeof record.max === 'number' ? record.max : 1e9,
        items: Array.isArray(record.items) ? record.items.map((item) => scriptStr(item)) : [],
      });
    }
  }
  const entry: BlenderRegisteredClass = {
    id: scriptingId('class'),
    kind,
    name: idname,
    label: scriptStr(members.bl_label ?? value.__class.name),
    region: scriptStr(members.bl_region_type ?? 'WINDOW'),
    properties,
    poll: members.poll ? 'defined' : '',
    sourceTextId: runtime.currentTextId,
  };
  runtime.scripting.registered = [
    ...runtime.scripting.registered.filter((existing) => existing.name !== idname),
    entry,
  ];
  runtime.closures.set(idname, value);
  return idname;
}

function contextFacade(runtime: ScriptRuntime): ScriptFacade {
  const scene = new ScriptFacade(
    'Scene',
    (name) => {
      const animation = runtime.document.animation;
      switch (name) {
        case 'frame_current':
          return runtime.document.sequencer?.currentFrame ?? runtime.scripting.frameCurrent;
        case 'frame_start':
          return animation?.frameStart ?? 1;
        case 'frame_end':
          return animation?.frameEnd ?? 250;
        case 'name':
          return 'Scene';
        default:
          return undefined;
      }
    },
    (name, value) => {
      if (typeof value !== 'number') return false;
      if (name === 'frame_current') {
        runtime.scripting.frameCurrent = Math.round(value);
        if (runtime.document.sequencer) runtime.document.sequencer.currentFrame = Math.round(value);
        return true;
      }
      if (name === 'frame_start' && runtime.document.animation) {
        runtime.document.animation.frameStart = Math.round(value);
        return true;
      }
      if (name === 'frame_end' && runtime.document.animation) {
        runtime.document.animation.frameEnd = Math.round(value);
        return true;
      }
      return false;
    },
  );
  const keymaps = new ScriptFacade('KeyMaps', (name) => {
    if (name !== 'new') return undefined;
    return builtinValue((_args, kwargs) => {
      const keymap = {
        id: scriptingId('keymap'),
        name: scriptStr(kwargs.name ?? '3D View'),
        spaceType: scriptStr(kwargs.space_type ?? 'VIEW_3D'),
        bindings: [] as { type: string; value: string; operator: string }[],
      };
      runtime.scripting.keymaps.push(keymap);
      return new ScriptFacade('KeyMap', (inner) => {
        if (inner === 'name') return keymap.name;
        if (inner !== 'keymap_items') return undefined;
        return new ScriptFacade('KeyMapItems', (method) => {
          if (method !== 'new') return undefined;
          return builtinValue((args, itemKwargs) => {
            const binding = {
              type: scriptStr(itemKwargs.type ?? 'A'),
              value: scriptStr(itemKwargs.value ?? 'PRESS'),
              operator: scriptStr(args[0] ?? ''),
            };
            keymap.bindings.push(binding);
            return { type: binding.type, value: binding.value, idname: binding.operator };
          });
        });
      });
    });
  });
  const windowManager = new ScriptFacade('WindowManager', (name) =>
    name === 'keyconfigs'
      ? new ScriptFacade('KeyConfigs', (inner) =>
          inner === 'addon'
            ? new ScriptFacade('KeyConfig', (deep) => (deep === 'keymaps' ? keymaps : undefined))
            : undefined,
        )
      : undefined,
  );
  return new ScriptFacade('Context', (name) => {
    switch (name) {
      case 'scene':
        return scene;
      case 'mode':
        return runtime.mode;
      case 'active_object': {
        const object = runtime.document.objects.find((entry) => entry.id === runtime.activeId);
        return object ? objectFacade(runtime, object) : null;
      }
      case 'selected_objects':
        return runtime.document.objects
          .filter((object) => runtime.selected.has(object.id))
          .map((object) => objectFacade(runtime, object));
      case 'window_manager':
        return windowManager;
      default:
        return undefined;
    }
  });
}

function opsFacade(runtime: ScriptRuntime, interpreter: () => Interpreter): ScriptFacade {
  const known: Record<
    string,
    Record<string, (kwargs: Record<string, ScriptRuntimeValue>) => ScriptRuntimeValue>
  > = {
    mesh: {
      primitive_cube_add: (kwargs) => addPrimitive(runtime, 'cube', 'Cube', kwargs),
      primitive_uv_sphere_add: (kwargs) => addPrimitive(runtime, 'sphere', 'Sphere', kwargs),
      primitive_cylinder_add: (kwargs) => addPrimitive(runtime, 'cylinder', 'Cylinder', kwargs),
      primitive_cone_add: (kwargs) => addPrimitive(runtime, 'cone', 'Cone', kwargs),
      primitive_plane_add: (kwargs) => addPrimitive(runtime, 'plane', 'Plane', kwargs),
      primitive_torus_add: (kwargs) => addPrimitive(runtime, 'torus', 'Torus', kwargs),
    },
    object: {
      delete: () => {
        const before = runtime.document.objects.length;
        runtime.document.objects = runtime.document.objects.filter(
          (object) => !runtime.selected.has(object.id),
        );
        runtime.selected.clear();
        return { deleted: before - runtime.document.objects.length };
      },
      select_all: (kwargs) => {
        runtime.selected =
          kwargs.action === 'DESELECT'
            ? new Set()
            : new Set(runtime.document.objects.map((object) => object.id));
        return { selected: runtime.selected.size };
      },
      duplicate: () => {
        const copies: BlenderObject[] = [];
        for (const object of runtime.document.objects.filter((entry) =>
          runtime.selected.has(entry.id),
        )) {
          const copy = structuredClone(object);
          copy.id = scriptingId('object');
          copy.name = uniqueObjectName(runtime.document, object.name);
          copies.push(copy);
        }
        runtime.document.objects.push(...copies);
        runtime.selected = new Set(copies.map((copy) => copy.id));
        return { duplicated: copies.length };
      },
    },
    transform: {
      translate: (kwargs) => {
        const delta = asVec3(kwargs.value) ?? [0, 0, 0];
        for (const object of runtime.document.objects)
          if (runtime.selected.has(object.id))
            object.transform.position = object.transform.position.map(
              (value, axis) => value + (delta[axis] ?? 0),
            ) as [number, number, number];
        return { translated: runtime.selected.size };
      },
    },
  };
  return new ScriptFacade(
    'Ops',
    (category) =>
      new ScriptFacade(`Ops.${category}`, (name) =>
        builtinValue((_args, kwargs) => {
          const handler = known[category]?.[name];
          if (handler) return handler(kwargs);
          const idname = `${category}.${name}`;
          const registered = runtime.scripting.registered.find(
            (entry) => entry.name === idname && entry.kind === 'operator',
          );
          if (!registered) throw new ScriptError(`unknown operator bpy.ops.${idname}`, 0);
          return callRegisteredOperator(runtime, interpreter, registered, kwargs);
        }),
      ),
  );
}

function callRegisteredOperator(
  runtime: ScriptRuntime,
  interpreter: () => Interpreter,
  registered: BlenderRegisteredClass,
  kwargs: Record<string, ScriptRuntimeValue>,
): ScriptRuntimeValue {
  let classValue = runtime.closures.get(registered.name);
  if (!classValue && registered.sourceTextId && runtime.depth < 4) {
    const text = runtime.scripting.texts.find((entry) => entry.id === registered.sourceTextId);
    if (text) {
      const nested = runScriptSource(runtime, text.source, text.id);
      for (const value of nested.env.vars.values())
        if (isScriptClass(value))
          if (scriptStr(value.__class.members.bl_idname ?? '') === registered.name)
            classValue = value;
    }
  }
  if (!classValue || !isScriptClass(classValue))
    throw new ScriptError(`operator ${registered.name} is not loaded; run its text first`, 0);
  const instance: Record<string, ScriptRuntimeValue> = { ...classValue.__class.members };
  for (const property of registered.properties)
    instance[property.name] =
      kwargs[property.name] ?? (property.defaultValue as ScriptRuntimeValue);
  const execute = instance.execute;
  if (!execute) throw new ScriptError(`operator ${registered.name} has no execute()`, 0);
  return interpreter().callValue(execute, [instance, contextFacade(runtime)], {}, 0);
}

function bpyFacade(runtime: ScriptRuntime, interpreter: () => Interpreter): ScriptFacade {
  const data = new ScriptFacade('BlendData', (name) => {
    switch (name) {
      case 'objects':
        return collectionFacade('Objects', () =>
          runtime.document.objects.map((object) => ({
            name: object.name,
            value: objectFacade(runtime, object),
          })),
        );
      case 'materials':
        return collectionFacade('Materials', () =>
          (runtime.document.materials ?? []).map((material) => ({
            name: material.name,
            value: { name: material.name, use_nodes: material.useNodes },
          })),
        );
      case 'texts':
        return collectionFacade('Texts', () =>
          runtime.scripting.texts.map((text) => ({
            name: text.name,
            value: { name: text.name, source: text.source },
          })),
        );
      case 'filepath':
        return '';
      default:
        return undefined;
    }
  });
  const typeNames = [
    'Operator',
    'Panel',
    'Menu',
    'UIList',
    'PropertyGroup',
    'GizmoGroup',
    'Node',
    'AddonPreferences',
  ];
  const types = new ScriptFacade('Types', (name) =>
    typeNames.includes(name) ? { __class: { name, members: {} } } : undefined,
  );
  const props = new ScriptFacade('Props', (name) => {
    const map: Record<string, BlenderScriptProperty['type']> = {
      FloatProperty: 'float',
      IntProperty: 'int',
      BoolProperty: 'bool',
      StringProperty: 'string',
      EnumProperty: 'enum',
      FloatVectorProperty: 'floatVector',
      FloatVectorColorProperty: 'color',
    };
    const type = map[name];
    return type ? propertyDefinition(type) : undefined;
  });
  const utils = new ScriptFacade('Utils', (name) => {
    if (name === 'register_class')
      return builtinValue((args) => registerClassValue(runtime, args[0] as ScriptRuntimeValue));
    if (name === 'unregister_class')
      return builtinValue((args) => {
        const value = args[0] as ScriptRuntimeValue;
        const idname = isScriptClass(value)
          ? scriptStr(value.__class.members.bl_idname ?? value.__class.name)
          : scriptStr(value);
        runtime.scripting.registered = runtime.scripting.registered.filter(
          (entry) => entry.name !== idname,
        );
        runtime.closures.delete(idname);
        return null;
      });
    if (name === 'user_resource')
      return builtinValue(
        (args) => `dockflow://user/${scriptStr(args[0] ?? 'scripts').toLowerCase()}`,
      );
    if (name === 'previews')
      return new ScriptFacade('Previews', (inner) =>
        inner === 'new' ? builtinValue(() => ({ previews: [] })) : undefined,
      );
    return undefined;
  });
  const handlers = new ScriptFacade('Handlers', (name) => {
    const event = name.replace(/_([a-z])/g, (_m, ch: string) => ch.toUpperCase());
    return new ScriptFacade(`HandlerList.${name}`, (method) => {
      if (method === 'append')
        return builtinValue((args) => {
          const fn = args[0] as ScriptRuntimeValue;
          const functionName = isScriptClosure(fn) ? fn.__closure.name : '';
          if (!functionName) throw new ScriptError('handler must be a script function', 0);
          runtime.scripting.handlers = [
            ...runtime.scripting.handlers.filter(
              (handler) => !(handler.event === event && handler.functionName === functionName),
            ),
            {
              id: scriptingId('handler'),
              event,
              textId: runtime.currentTextId,
              functionName,
              persistent: false,
            },
          ];
          return null;
        });
      if (method === 'remove')
        return builtinValue((args) => {
          const fn = args[0] as ScriptRuntimeValue;
          const functionName = isScriptClosure(fn) ? fn.__closure.name : '';
          runtime.scripting.handlers = runtime.scripting.handlers.filter(
            (handler) => !(handler.event === event && handler.functionName === functionName),
          );
          return null;
        });
      return undefined;
    });
  });
  const app = new ScriptFacade('App', (name) => {
    switch (name) {
      case 'version':
        return [4, 2, 0];
      case 'version_string':
        return '4.2.0-dockflow';
      case 'handlers':
        return handlers;
      case 'timers':
        return new ScriptFacade('Timers', (method) => {
          if (method !== 'register') return undefined;
          return builtinValue((args, kwargs) => {
            const fn = args[0] as ScriptRuntimeValue;
            const functionName = isScriptClosure(fn) ? fn.__closure.name : '';
            if (!functionName) throw new ScriptError('timer must be a script function', 0);
            const interval = typeof kwargs.first_interval === 'number' ? kwargs.first_interval : 1;
            runtime.scripting.timers = runtime.scripting.timers.filter(
              (timer) =>
                !(timer.textId === runtime.currentTextId && timer.functionName === functionName),
            );
            runtime.scripting.timers.push({
              id: scriptingId('timer'),
              textId: runtime.currentTextId,
              functionName,
              intervalSeconds: clamp(interval, 0.01, 86400),
              nextRunAt: Date.now() + interval * 1000,
              repeat: kwargs.persistent === true,
            });
            return null;
          });
        });
      case 'driver_namespace':
        return new ScriptFacade(
          'DriverNamespace',
          (key) => {
            const found = runtime.scripting.driverFunctions.find((entry) => entry.name === key);
            return found ? found.expression : undefined;
          },
          undefined,
          {
            get: (key) =>
              runtime.scripting.driverFunctions.find((entry) => entry.name === key)?.expression,
            set: (key, value) => {
              const functionName = isScriptClosure(value) ? value.__closure.name : '';
              const expression = functionName
                ? `__script__:${runtime.currentTextId}:${functionName}`
                : scriptStr(value);
              runtime.scripting.driverFunctions = [
                ...runtime.scripting.driverFunctions.filter((entry) => entry.name !== key),
                { name: key.slice(0, 100), expression },
              ];
            },
          },
        );
      default:
        return undefined;
    }
  });
  const path = new ScriptFacade('Path', (name) => {
    if (name === 'abspath')
      return builtinValue((args) => scriptStr(args[0] ?? '').replace(/^\/\//, 'dockflow://scene/'));
    if (name === 'basename')
      return builtinValue(
        (args) =>
          scriptStr(args[0] ?? '')
            .split('/')
            .pop() ?? '',
      );
    if (name === 'relpath')
      return builtinValue(
        (args) => `//${scriptStr(args[0] ?? '').replace(/^dockflow:\/\/scene\//, '')}`,
      );
    return undefined;
  });
  return new ScriptFacade('bpy', (name) => {
    switch (name) {
      case 'data':
        return data;
      case 'context':
        return contextFacade(runtime);
      case 'ops':
        return opsFacade(runtime, interpreter);
      case 'types':
        return types;
      case 'props':
        return props;
      case 'utils':
        return utils;
      case 'app':
        return app;
      case 'path':
        return path;
      default:
        return undefined;
    }
  });
}

function makeRuntime(document: BlenderSceneDocument): ScriptRuntime {
  const scripting = normalizeScripting(document);
  return {
    document,
    scripting,
    selected: new Set(document.objects[0] ? [document.objects[0].id] : []),
    activeId: document.objects[0]?.id ?? '',
    mode: 'OBJECT',
    currentTextId: '',
    depth: 0,
    closures: new Map(),
  };
}

function runScriptSource(
  runtime: ScriptRuntime,
  source: string,
  textId: string,
  seedVars: Record<string, BlenderScriptValue> = {},
  seedBpy = false,
): { output: string[]; value: ScriptRuntimeValue; env: Environment; steps: number } {
  const env = new Environment();
  let interpreter: Interpreter;
  const bpy = bpyFacade(runtime, () => interpreter);
  interpreter = new Interpreter(env, runtime.scripting.limits, {
    bpy,
    math: MATH_MODULE,
  });
  if (seedBpy) {
    env.define('bpy', bpy);
    env.define('math', MATH_MODULE);
  }
  for (const [name, value] of Object.entries(scriptBuiltins(() => interpreter)))
    env.define(name, value);
  for (const [name, value] of Object.entries(seedVars))
    env.define(name, value as ScriptRuntimeValue);
  const previousText = runtime.currentTextId;
  runtime.currentTextId = textId;
  runtime.depth++;
  try {
    const result = interpreter.run(source);
    return { ...result, env };
  } finally {
    runtime.currentTextId = previousText;
    runtime.depth--;
  }
}

export interface ScriptRunOutcome {
  output: string[];
  error: string;
  steps: number;
}

/** Run a text data-block server-side; manual runs are always allowed,
 * auto-run on load is gated by trust (see runAutoRunTexts). */
export function runScriptText(
  document: BlenderSceneDocument,
  textId: string,
  headless = false,
): ScriptRunOutcome {
  const runtime = makeRuntime(document);
  const text = runtime.scripting.texts.find((entry) => entry.id === textId);
  if (!text) throw new Error('script text not found');
  const startedAt = Date.now();
  try {
    const result = runScriptSource(runtime, text.source, text.id);
    text.registered = runtime.scripting.registered.some((entry) => entry.sourceTextId === text.id);
    for (const line of result.output) logScript(runtime.scripting, 'info', line);
    logScript(runtime.scripting, 'info', `ran ${text.name} (${result.steps} steps)`);
    if (headless)
      runtime.scripting.jobs = [
        ...runtime.scripting.jobs.slice(-99),
        {
          id: scriptingId('job'),
          textId: text.id,
          status: 'done',
          startedAt,
          finishedAt: Date.now(),
          log: result.output,
          error: '',
        },
      ];
    return { output: result.output, error: '', steps: result.steps };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'script failed';
    logScript(runtime.scripting, 'error', `${text.name}: ${message}`);
    if (headless)
      runtime.scripting.jobs = [
        ...runtime.scripting.jobs.slice(-99),
        {
          id: scriptingId('job'),
          textId: text.id,
          status: 'error',
          startedAt,
          finishedAt: Date.now(),
          log: [],
          error: message,
        },
      ];
    return { output: [], error: message, steps: 0 };
  }
}

/** Auto-run gate: only trusted texts run on load, and only when the
 * master auto-run switch is on. Returns names that ran. */
export function runAutoRunTexts(document: BlenderSceneDocument): string[] {
  const scripting = normalizeScripting(document);
  if (!scripting.trust.autoRunEnabled || !scripting.trust.runOnLoad) return [];
  const ran: string[] = [];
  for (const text of scripting.texts)
    if (text.autoRun && text.trusted && scripting.trust.trustedTextIds.includes(text.id)) {
      runScriptText(document, text.id);
      ran.push(text.name);
    }
  return ran;
}

/** Console: statement or expression, JSON-safe namespace persists. */
export function runConsoleLine(
  document: BlenderSceneDocument,
  source: string,
): ScriptRunOutcome & { value: string } {
  const runtime = makeRuntime(document);
  runtime.scripting.consoleHistory = [...runtime.scripting.consoleHistory.slice(-199), source];
  try {
    const result = runScriptSource(runtime, source, '', runtime.scripting.consoleVars, true);
    const vars: Record<string, BlenderScriptValue> = {};
    for (const [name, value] of result.env.vars) {
      if (name.startsWith('__')) continue;
      const projected = toScriptValue(value);
      if (projected !== undefined) vars[name] = projected;
    }
    runtime.scripting.consoleVars = vars;
    const valueText = result.value === null ? '' : scriptRepr(result.value);
    for (const line of result.output) logScript(runtime.scripting, 'info', line);
    if (valueText) logScript(runtime.scripting, 'info', valueText);
    return { output: result.output, error: '', steps: result.steps, value: valueText };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'console failed';
    logScript(runtime.scripting, 'error', message);
    return { output: [], error: message, steps: 0, value: '' };
  }
}

export function consoleCompletions(document: BlenderSceneDocument, prefix: string): string[] {
  const scripting = normalizeScripting(document);
  const candidates = [
    ...API_DOCS.map((entry) => entry.path),
    ...Object.keys(scripting.consoleVars),
    'bpy',
    'print',
    'len',
    'range',
    'list',
    'dict',
    'sorted',
    'enumerate',
  ];
  const needle = prefix.trim();
  return [...new Set(candidates.filter((candidate) => candidate.startsWith(needle)))].slice(0, 24);
}

function callScriptFunction(
  document: BlenderSceneDocument,
  textId: string,
  functionName: string,
  args: ScriptRuntimeValue[],
): ScriptRuntimeValue {
  const runtime = makeRuntime(document);
  const text = runtime.scripting.texts.find((entry) => entry.id === textId);
  if (!text) throw new Error('script text not found');
  const result = runScriptSource(runtime, text.source, text.id);
  const fn = result.env.lookup(functionName);
  if (!fn) throw new Error(`function ${functionName} not found in ${text.name}`);
  const env = new Environment();
  let interpreter: Interpreter;
  interpreter = new Interpreter(env, runtime.scripting.limits, {
    bpy: bpyFacade(runtime, () => interpreter),
    math: MATH_MODULE,
  });
  return interpreter.callValue(fn, args, {}, 0);
}

export function fireScriptHandler(document: BlenderSceneDocument, event: string): string[] {
  const scripting = normalizeScripting(document);
  if (event === 'loadPost') runAutoRunTexts(document);
  const fired: string[] = [];
  for (const handler of scripting.handlers.filter((entry) => entry.event === event)) {
    try {
      const runtime = makeRuntime(document);
      callScriptFunction(document, handler.textId, handler.functionName, [
        contextFacade(runtime).get('scene') as ScriptRuntimeValue,
      ]);
      fired.push(handler.functionName);
      logScript(scripting, 'info', `handler ${event}: ${handler.functionName}`);
    } catch (error) {
      logScript(
        scripting,
        'error',
        `handler ${event} ${handler.functionName}: ${error instanceof Error ? error.message : 'failed'}`,
      );
    }
  }
  return fired;
}

export function tickScriptTimers(document: BlenderSceneDocument, now = Date.now()): string[] {
  const scripting = normalizeScripting(document);
  const fired: string[] = [];
  for (const timer of [...scripting.timers]) {
    if (timer.nextRunAt === 0 || timer.nextRunAt > now) continue;
    try {
      const returned = callScriptFunction(document, timer.textId, timer.functionName, []);
      fired.push(timer.functionName);
      if (typeof returned === 'number' && returned > 0) {
        timer.intervalSeconds = clamp(returned, 0.01, 86400);
        timer.nextRunAt = now + returned * 1000;
        timer.repeat = true;
      } else if (timer.repeat) timer.nextRunAt = now + timer.intervalSeconds * 1000;
      else scripting.timers = scripting.timers.filter((entry) => entry.id !== timer.id);
    } catch (error) {
      logScript(
        scripting,
        'error',
        `timer ${timer.functionName}: ${error instanceof Error ? error.message : 'failed'}`,
      );
      scripting.timers = scripting.timers.filter((entry) => entry.id !== timer.id);
    }
  }
  return fired;
}

export function evaluateDriverFunction(
  document: BlenderSceneDocument,
  name: string,
  variables: Record<string, number>,
): number {
  const scripting = normalizeScripting(document);
  const entry = scripting.driverFunctions.find((candidate) => candidate.name === name);
  if (!entry) throw new Error(`driver function ${name} not found`);
  const scriptMatch = /^__script__:([^:]+):(.+)$/.exec(entry.expression);
  if (scriptMatch) {
    const args = Object.values(variables);
    const value = callScriptFunction(
      document,
      scriptMatch[1] as string,
      scriptMatch[2] as string,
      args,
    );
    if (typeof value !== 'number') throw new Error('driver function did not return a number');
    return value;
  }
  const runtime = makeRuntime(document);
  const result = runScriptSource(runtime, entry.expression, '', variables);
  if (typeof result.value !== 'number')
    throw new Error('driver expression did not evaluate to a number');
  return result.value;
}

/** Node Wrangler core over the first material node tree. */
export function nodeWrangler(
  document: BlenderSceneDocument,
  op: string,
  nodeId = '',
): { message: string; detail: Record<string, BlenderScriptValue> } {
  const material = (document.materials ?? []).find((entry) => entry.nodeTree);
  if (!material?.nodeTree)
    throw new Error('no material node tree; add a material with nodes first');
  const tree = material.nodeTree;
  const node = tree.nodes.find((entry) => entry.id === nodeId) ?? tree.nodes[0];
  if (!node) throw new Error('node tree is empty');
  switch (op) {
    case 'previewNode': {
      for (const entry of tree.nodes) entry.props.preview = entry.id === node.id;
      return { message: `previewing ${node.name}`, detail: { nodeId: node.id } };
    }
    case 'frameSelected': {
      const selected = tree.nodes.filter((entry) => entry.props.selected === true);
      const framed = selected.length ? selected : tree.nodes;
      const xs = framed.map((entry) => entry.x);
      const ys = framed.map((entry) => entry.y);
      const bounds = {
        minX: Math.min(...xs),
        minY: Math.min(...ys),
        maxX: Math.max(...xs),
        maxY: Math.max(...ys),
      };
      return {
        message: `framed ${framed.length} nodes`,
        detail: { ...bounds, count: framed.length },
      };
    }
    case 'mixInsert': {
      const mix = {
        id: scriptingId('node'),
        type: 'MixRGB',
        name: 'Mix',
        x: node.x + 220,
        y: node.y,
        inputs: {},
        props: { blendType: 'MIX', factor: 0.5 },
      };
      const outgoing = tree.links.filter((link) => link.fromNode === node.id);
      for (const link of outgoing) link.fromNode = mix.id;
      tree.nodes.push(mix);
      tree.links.push({
        id: scriptingId('link'),
        fromNode: node.id,
        fromSocket: 'Color',
        toNode: mix.id,
        toSocket: 'Color1',
      });
      return { message: `inserted Mix after ${node.name}`, detail: { nodeId: mix.id } };
    }
    case 'lazyConnect': {
      const target =
        tree.nodes.find((entry) => entry.id !== node.id && entry.id === nodeId) ??
        tree.nodes.find((entry) => entry.id !== node.id);
      if (!target) throw new Error('lazy connect needs a second node');
      const link = {
        id: scriptingId('link'),
        fromNode: node.id,
        fromSocket: 'Color',
        toNode: target.id,
        toSocket: 'Color',
      };
      tree.links.push(link);
      return { message: `connected ${node.name} -> ${target.name}`, detail: { linkId: link.id } };
    }
    case 'reloadImages': {
      const images = tree.nodes.filter((entry) => entry.type.includes('Image'));
      for (const image of images) image.props.reloadedAt = Date.now();
      return { message: `reloaded ${images.length} image nodes`, detail: { count: images.length } };
    }
    case 'cycleBlendType': {
      const blends = ['MIX', 'ADD', 'MULTIPLY', 'SCREEN', 'OVERLAY'];
      const current = typeof node.props.blendType === 'string' ? node.props.blendType : 'MIX';
      const next = blends[(blends.indexOf(current) + 1) % blends.length] as string;
      node.props.blendType = next;
      return { message: `${node.name} blend ${next}`, detail: { blendType: next } };
    }
    case 'textureSetup': {
      const setup = ['TexCoord', 'Mapping', 'ImageTexture'].map((type, index) => ({
        id: scriptingId('node'),
        type,
        name: type,
        x: node.x - 660 + index * 220,
        y: node.y,
        inputs: {},
        props: {},
      }));
      tree.nodes.push(...setup);
      tree.links.push(
        {
          id: scriptingId('link'),
          fromNode: setup[0]?.id ?? '',
          fromSocket: 'UV',
          toNode: setup[1]?.id ?? '',
          toSocket: 'Vector',
        },
        {
          id: scriptingId('link'),
          fromNode: setup[1]?.id ?? '',
          fromSocket: 'Vector',
          toNode: setup[2]?.id ?? '',
          toSocket: 'Vector',
        },
        {
          id: scriptingId('link'),
          fromNode: setup[2]?.id ?? '',
          fromSocket: 'Color',
          toNode: node.id,
          toSocket: 'Base Color',
        },
      );
      return {
        message: `texture setup for ${node.name}`,
        detail: { nodes: setup.map((entry) => entry.type) },
      };
    }
    default:
      throw new Error(`unknown Node Wrangler operation ${op}`);
  }
}

export function scriptingReadout(document: BlenderSceneDocument, query = '') {
  const scripting = normalizeScripting(document);
  return {
    textCount: scripting.texts.length,
    registeredCount: scripting.registered.length,
    registered: scripting.registered.map((entry) => ({
      name: entry.name,
      kind: entry.kind,
      label: entry.label,
      properties: entry.properties.map((property) => property.name),
    })),
    handlerCount: scripting.handlers.length,
    timerCount: scripting.timers.length,
    keymapCount: scripting.keymaps.length,
    addonCount: scripting.addons.length,
    enabledAddons: scripting.addons.filter((addon) => addon.enabled).map((addon) => addon.id),
    driverFunctions: scripting.driverFunctions.map((entry) => entry.name),
    consoleNames: Object.keys(scripting.consoleVars),
    completions: consoleCompletions(document, query),
    apiDocs: searchApiDocs(query).slice(0, 12),
    autoRunBlocked: scripting.texts
      .filter((text) => text.autoRun && !(scripting.trust.autoRunEnabled && text.trusted))
      .map((text) => text.name),
    limits: scripting.limits,
    jobCount: scripting.jobs.length,
    logTail: scripting.infoLog.slice(-12),
  };
}
