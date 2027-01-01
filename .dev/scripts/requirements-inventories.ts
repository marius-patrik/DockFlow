/**
 * Generated requirement inventories (issue #1817): native commands,
 * settings sections/keys, tRPC namespaces/procedures, and the
 * canonical file-type registry sets, derived from the canonical
 * registries so requirements define these surfaces exactly instead
 * of restating a subset. Every entry is one table row; the row
 * parser (requirements-rows.ts) enumerates each as a `table-row`
 * with a stable req id (state `none`: existence in the registry is
 * the derived fact, behaviour state lives in the owning checklist).
 * Regeneration preserves each entry's id by its entry key, and
 * `--write` allocates ids for new entries through the canonical
 * allocator, never a second one here.
 *
 * Sources of truth:
 * - Commands: the pure command catalogues (Document, KiCad, CAD, Video
 *   menus/hotkeys, Music, editor actions, debug, VS Code aliases)
 *   imported as data, every inline registry object
 *   (`id`/`label`/`category`/`defaultBinding`) in client/lib/plugins,
 *   the template families generated from the panel / editor-layout /
 *   tiling catalogues, and the tuple-, template- and range-generated
 *   registrations plus dynamic command families in the shell command
 *   files, parsed statically from their registration sites. A
 *   registration form the collector cannot enumerate, a duplicated
 *   inline definition, or a VS Code alias whose target is absent is a
 *   gate failure, never a silently shorter inventory (issue #1773).
 * - Settings: `settings.yaml` sections and fields.
 * - File types: `FILE_TYPE_FAMILIES` in
 *   `packages/client/src/lib/file-types.ts` (advertised = openable).
 * - tRPC: the `appRouter` composition in `packages/server/src/trpc.ts`,
 *   followed statically through imports, spreads, re-exports, nested
 *   routers and router factories. Static following keeps the gate
 *   side-effect free (importing the server router starts services);
 *   an unresolved router or procedure is a gate failure, never a
 *   silently shorter inventory.
 *
 *   bun .dev/scripts/requirements-inventories.ts          # gate
 *   bun .dev/scripts/requirements-inventories.ts --write  # regenerate
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { DEBUG_COMMANDS } from '../../packages/client/src/lib/debug-commands';
import { FILE_TYPE_FAMILIES, routeForPath } from '../../packages/client/src/lib/file-types';
import { PCB_COMMANDS } from '../../packages/client/src/lib/kicad/customisation';
import { MUSIC_COMMANDS } from '../../packages/client/src/lib/music-shell';
import { VIDEO_HOTKEYS } from '../../packages/client/src/lib/video-hotkeys';
import { VIDEO_MENU_ITEMS, videoMenuCommandPlan } from '../../packages/client/src/lib/video-menus';
import { PANEL_CATALOGUE } from '../../packages/lib/src/panel-ids';
import { TILING_LAYOUTS } from '../../packages/lib/src/window-manager/window-types';
import { CAD_COMMANDS } from '../../plugins/cad/functions/customisation';
import { EDITOR_ACTION_COMMANDS } from '../../plugins/code/functions/editor-actions';
import { EDITOR_GROUP_LAYOUTS } from '../../plugins/code/functions/editor-group-layout';
import { VSCODE_COMMAND_ALIASES } from '../../plugins/code/functions/vscode-command-aliases';
import { DOCUMENT_SHORTCUTS } from '../../plugins/document/functions/keyboard-shortcut-catalogue';
import { PDF_SHORTCUTS } from '../../plugins/document/functions/pdf-shortcuts';
import { assignMissingIds, listRequirementsFiles } from './requirements-rows';

const root = path.resolve(import.meta.dir, '../..');

export interface CommandEntry {
  id: string;
  label: string;
  category: string;
  binding: string;
  source: string;
}

function escapeCell(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
}

// --- Static parsing of generated command registrations ---------------------
//
// Shell commands are also registered from tuple tables
// (`[['view.zoom-in', 'Zoom in (UI)', 'mod+alt+=', 1]] as const).map(
// ([id, label, defaultBinding]) => registerCommand({ id, label, … }))`),
// from tuple/range template families (`window.focus-${direction}`,
// `workspace.switch-${n}`), and as dynamic families whose ids come from
// user data (`tasks.run.${task.id}`). These helpers evaluate exactly
// those literal forms from the registration site itself, so the
// inventory derives from the one definition in code instead of a
// hand-maintained parallel list.

/** Index of the bracket matching `text[start]`, honouring strings. */
function matchPair(text: string, start: number, open: string, close: string): number {
  let depth = 0;
  let quote: string | null = null;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const char = text[i] ?? '';
    if (quote) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === quote) quote = null;
    } else if (char === "'" || char === '"' || char === '`') quote = char;
    else if (char === open) depth++;
    else if (char === close) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return text.length - 1;
}

/** Value of a single/double-quoted literal, or null for anything else. */
function stringLiteral(expr: string): string | null {
  const match = expr.trim().match(/^'((?:\\.|[^'\\])*)'$|^"((?:\\.|[^"\\])*)"$/);
  if (!match) return null;
  return (match[1] ?? match[2] ?? '').replace(/\\(.)/g, '$1');
}

/** Top-level `field: expr` / shorthand parts of an object literal body. */
function objectFields(body: string): Map<string, string> {
  const fields = new Map<string, string>();
  for (const part of splitTopLevel(body)) {
    const match = part.match(/^([A-Za-z_$][\w$]*)\s*(?::\s*([\s\S]*))?$/);
    if (match) fields.set(match[1] ?? '', (match[2] ?? match[1] ?? '').trim());
  }
  return fields;
}

/** Evaluate a `prefix${var}suffix` template against literal variables. */
function evalTemplate(expr: string, vars: Map<string, string>): string | null {
  const match = expr.trim().match(/^`([^`]*)`$/);
  if (!match) return null;
  let failed = false;
  const value = (match[1] ?? '').replace(/\$\{([A-Za-z_$][\w$]*)\}/g, (_whole, name: string) => {
    const resolved = vars.get(name);
    if (resolved === undefined) failed = true;
    return resolved ?? '';
  });
  return failed ? null : value;
}

/** Evaluate an id/label/binding expression over literal variables. */
function evalField(expr: string, vars: Map<string, string>): string | null {
  const literal = stringLiteral(expr);
  if (literal !== null) return literal;
  const template = evalTemplate(expr, vars);
  if (template !== null) return template;
  const ident = expr.trim().match(/^([A-Za-z_$][\w$]*)$/);
  if (ident) return vars.get(ident[1] ?? '') ?? null;
  const replace = expr
    .trim()
    .match(/^([A-Za-z_$][\w$]*)\.replace\(\s*('(?:\\.|[^'\\])*')\s*,\s*('(?:\\.|[^'\\])*')\s*\)$/);
  if (replace) {
    const base = vars.get(replace[1] ?? '');
    const from = stringLiteral(replace[2] ?? '');
    const to = stringLiteral(replace[3] ?? '');
    if (base !== undefined && from !== null && to !== null) return base.replace(from, to);
  }
  return null;
}

/** Bodies of the registerCommand object literals in a code fragment. */
function registerBodies(fragment: string): string[] {
  const bodies: string[] = [];
  for (const match of fragment.matchAll(/registerCommand\(\{/g)) {
    const start = (match.index ?? 0) + match[0].length - 1;
    bodies.push(fragment.slice(start + 1, matchPair(fragment, start, '{', '}')));
  }
  return bodies;
}

/**
 * The registration fragment a `.map`/`.flatMap` callback returns: one
 * registerCommand call, or the array of them a flatMap returns. Taking
 * only that fragment keeps later registrations out of the family.
 */
function callbackFragment(text: string, from: number): string {
  const rest = text.slice(from);
  const trimmed = rest.replace(/^\s+/, '');
  if (trimmed.startsWith('[')) return trimmed.slice(0, matchPair(trimmed, 0, '[', ']') + 1);
  const call = trimmed.indexOf('registerCommand({');
  if (call < 0) return '';
  const start = call + 'registerCommand('.length;
  return trimmed.slice(call, matchPair(trimmed, start, '(', ')') + 1);
}

export function collectCommands(): CommandEntry[] {
  const byId = new Map<string, CommandEntry>();
  const add = (entry: CommandEntry) => {
    const existing = byId.get(entry.id);
    if (!existing) {
      byId.set(entry.id, entry);
      return;
    }
    // Merge: fill blanks, keep every source that defines the command.
    existing.label ||= entry.label;
    existing.category ||= entry.category;
    existing.binding ||= entry.binding;
    if (!existing.source.split(', ').includes(entry.source))
      existing.source = `${existing.source}, ${entry.source}`;
  };

  for (const c of DOCUMENT_SHORTCUTS)
    add({
      id: c.id,
      label: c.labels.en,
      category: `Document ${c.category}`,
      binding: c.binding,
      source: 'document catalogue',
    });
  for (const c of PDF_SHORTCUTS)
    add({
      id: c.id,
      label: c.label,
      category: 'PDF',
      binding: c.binding,
      source: 'pdf catalogue',
    });
  for (const c of PCB_COMMANDS)
    add({
      id: c.id,
      label: c.label,
      category: `KiCad ${c.category}`,
      binding: c.dockflowBinding,
      source: 'kicad catalogue',
    });
  for (const c of CAD_COMMANDS)
    add({
      id: c.id,
      label: c.label,
      category: `CAD ${c.workspace}`,
      binding: c.defaultBinding,
      source: 'cad catalogue',
    });
  for (const item of VIDEO_MENU_ITEMS)
    add({
      id: item.commandId,
      label: item.label,
      category: `Video ${item.menu} menu`,
      binding: '',
      source: 'video menu catalogue',
    });
  for (const h of VIDEO_HOTKEYS)
    add({
      id: h.commandId,
      label: h.label,
      category: `Video ${h.group}`,
      binding: h.defaultBinding,
      source: 'video hotkey catalogue',
    });
  for (const c of MUSIC_COMMANDS)
    add({
      id: c.id,
      label: c.labelKey,
      category: 'Music',
      binding: c.defaultBinding,
      source: 'music catalogue',
    });
  for (const [id, label] of EDITOR_ACTION_COMMANDS)
    add({ id, label, category: 'Editor', binding: '', source: 'editor action catalogue' });
  for (const c of DEBUG_COMMANDS)
    add({
      id: c.id,
      label: c.title,
      category: c.category,
      binding: c.keybinding ?? '',
      source: 'debug catalogue',
    });
  for (const a of VSCODE_COMMAND_ALIASES)
    add({
      id: a.id,
      label: `${a.label} (alias of ${a.targetId})`,
      category: a.category,
      binding: a.defaultBinding ?? '',
      source: 'vscode alias catalogue',
    });

  // Template families generated from canonical catalogues at the
  // registration site (`panel.open.${id}`, `view.editor-layout-${…}`,
  // `window.tiling-${…}`): enumerate the same catalogue the shell maps.
  const accountedTemplates = new Set<string>();
  for (const panel of PANEL_CATALOGUE)
    add({
      id: `panel.open.${panel.id}`,
      label: `Open ${panel.title}`,
      category: 'Panels',
      binding: '',
      source: 'panel catalogue (template)',
    });
  accountedTemplates.add('panel.open.');
  for (const preset of EDITOR_GROUP_LAYOUTS)
    add({
      id: `view.editor-layout-${preset.id}`,
      label: `Editor Layout: ${preset.label}`,
      category: 'View',
      binding: '',
      source: 'editor layout catalogue (template)',
    });
  accountedTemplates.add('view.editor-layout-');
  for (const layout of TILING_LAYOUTS)
    add({
      id: `window.tiling-${layout.id}`,
      label: `Tiling layout: ${layout.label}`,
      category: 'Window',
      binding: '',
      source: 'tiling layout catalogue (template)',
    });
  accountedTemplates.add('window.tiling-');

  // Inline registry objects anywhere in the client/lib/plugin trees.
  const grepFiles = (needle: string): string[] =>
    execFileSync(
      'git',
      ['grep', '-l', needle, '--', 'packages/client/src', 'packages/lib/src', 'plugins'],
      { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
    )
      .split('\n')
      .filter((file) => /\.(ts|tsx)$/.test(file));
  const pattern =
    /id:\s*'([^']+)'\s*,\s*\n?\s*label:\s*'([^']*)'\s*,\s*\n?\s*category:\s*'([^']*)'(?:\s*,\s*\n?\s*defaultBinding:\s*'([^']*)')?/g;
  // One inline definition per command id: the same id defined twice in
  // registry objects (omnibar.focus in client and lib) means two
  // handlers race for one registry slot, so it fails here instead of
  // merging silently. Catalogue/registry overlap stays a merge: the
  // catalogue is the definition, the registry object its registration.
  const inlineDefinedIn = new Map<string, string>();
  const duplicates: string[] = [];
  for (const file of grepFiles('category:')) {
    const text = readFileSync(path.join(root, file), 'utf8');
    for (const match of text.matchAll(pattern)) {
      // Registry command ids are namespaced (`workbench.…`); unnamespaced
      // id/label/category objects are templates and samples, not commands.
      if (!(match[1] ?? '').includes('.')) continue;
      const id = match[1] ?? '';
      const first = inlineDefinedIn.get(id);
      if (first) duplicates.push(`${id} (${first}, ${file})`);
      else inlineDefinedIn.set(id, file);
      add({
        id,
        label: match[2] ?? '',
        category: match[3] ?? '',
        binding: (match[4] ?? '').replace(/\\\\/g, '\\'),
        source: 'registry',
      });
    }
  }
  if (duplicates.length > 0)
    throw new Error(
      `requirements-inventories: command ids defined inline more than once: ${duplicates.join('; ')}`,
    );

  // Tuple-, template- and range-generated registrations, parsed from
  // the registration sites: `[[…]] as const).map(([id, label, …]) =>
  // registerCommand({ id, label, … }))`, the same shape with template
  // ids (`window.snap-${zone}`, direction flatMaps), and numeric ranges
  // (`[1, …, 9].map((n) => registerCommand({ id: \`…-${n}\` }))`).
  const registrationFiles = grepFiles('registerCommand');
  const gaps: string[] = [];
  const addGenerated = (body: string, vars: Map<string, string>, file: string): void => {
    const fields = objectFields(body);
    const idExpr = fields.get('id') ?? '';
    const id = evalField(idExpr, vars);
    const label = evalField(fields.get('label') ?? '', vars);
    const category = stringLiteral(fields.get('category') ?? '');
    const binding = fields.has('defaultBinding')
      ? evalField(fields.get('defaultBinding') ?? '', vars)
      : '';
    if (id === null || label === null || category === null || binding === null) {
      gaps.push(`${file}: unenumerable generated registration id=${idExpr}`);
      return;
    }
    if (idExpr.trim().startsWith('`'))
      accountedTemplates.add(idExpr.trim().slice(1).split('${')[0] ?? '');
    add({
      id,
      label,
      category,
      binding,
      source: idExpr.trim().startsWith('`') ? 'template registry' : 'tuple registry',
    });
  };
  for (const file of registrationFiles) {
    const text = readFileSync(path.join(root, file), 'utf8');
    for (const match of text.matchAll(
      /\]\s*as const\s*\)\.(?:map|flatMap)\(\(\[([^\]]+)\]\)\s*=>/g,
    )) {
      // The tuple table is the bracketed literal ending at this `]`.
      const close = match.index ?? 0;
      let depth = 0;
      let open = close;
      for (let i = close; i >= 0; i--) {
        if (text[i] === ']') depth++;
        else if (text[i] === '[') {
          depth--;
          if (depth === 0) {
            open = i;
            break;
          }
        }
      }
      const names = (match[1] ?? '').split(',').map((name) => name.trim());
      const bodies = registerBodies(callbackFragment(text, close + match[0].length));
      for (const entry of splitTopLevel(text.slice(open + 1, close))) {
        if (!entry.startsWith('[')) continue;
        const values = splitTopLevel(entry.slice(1, matchPair(entry, 0, '[', ']')));
        const vars = new Map<string, string>();
        names.forEach((name, index) => {
          const raw = (values[index] ?? '').trim();
          vars.set(name, stringLiteral(raw) ?? raw);
        });
        for (const body of bodies) addGenerated(body, vars, file);
      }
    }
    for (const match of text.matchAll(
      /\[((?:\d+\s*,\s*)+\d+)\]\.(?:map|flatMap)\(\(([A-Za-z_$][\w$]*)\)\s*=>/g,
    )) {
      const bodies = registerBodies(callbackFragment(text, (match.index ?? 0) + match[0].length));
      for (const raw of (match[1] ?? '').split(',')) {
        const vars = new Map([[match[2] ?? '', raw.trim()]]);
        for (const body of bodies) addGenerated(body, vars, file);
      }
    }
  }

  // Dynamic families: ids minted from user data at runtime, listed as
  // the pattern they follow. A new dynamic template has no pattern row
  // until it is described here, so it fails by name instead of hiding.
  const dynamicFamilies: Record<string, { id: string; label: string }> = {
    'tasks.run.${task.id}': {
      id: 'tasks.run.*',
      label: 'Run task: <task label> (dynamic, one per workspace task)',
    },
    'symbol.${symbol.path}:${symbol.line}': {
      id: 'symbol.<path>:<line>',
      label: 'Symbol: <name> — <kind> · <path>:<line> (dynamic, one per workspace symbol)',
    },
  };
  for (const file of grepFiles('replaceDynamicCommands')) {
    const text = readFileSync(path.join(root, file), 'utf8');
    for (const site of text.matchAll(/replaceDynamicCommands\(/g)) {
      const region = text.slice(site.index ?? 0, (site.index ?? 0) + 4000);
      const template = region.match(/id:\s*`([^`]*\$\{[^`]*)`/);
      if (!template) continue;
      const family = dynamicFamilies[template[1] ?? ''];
      if (!family) {
        gaps.push(`${file}: undescribed dynamic command family ${template[1]}`);
        continue;
      }
      accountedTemplates.add((template[1] ?? '').split('${')[0] ?? '');
      const category = region.slice(template.index ?? 0).match(/category:\s*'([^']*)'/)?.[1] ?? '';
      add({
        id: family.id,
        label: family.label,
        category,
        binding: '',
        source: 'dynamic registry',
      });
    }
  }

  // Completeness guard: every registerCommand/useKeyCommand site must
  // be one the collector enumerated — a literal id in the inventory, a
  // template family accounted above, a tuple/catalogue shorthand, or a
  // catalogue-driven id expression whose catalogue is imported above.
  const catalogueIdExpressions = new Set([
    'command.id', // CAD_COMMANDS / PCB_COMMANDS
    'shortcut.id', // DOCUMENT_SHORTCUTS
    'def.id', // MUSIC_COMMANDS
    'hotkey.commandId', // VIDEO_HOTKEYS
    'menuItem.commandId', // VIDEO_MENU_ITEMS
  ]);
  for (const file of registrationFiles) {
    const text = readFileSync(path.join(root, file), 'utf8');
    for (const match of text.matchAll(/(?:registerCommand|useKeyCommand)\(\{/g)) {
      const start = (match.index ?? 0) + match[0].length - 1;
      const fields = objectFields(text.slice(start + 1, matchPair(text, start, '{', '}')));
      const idExpr = (fields.get('id') ?? '').trim();
      const literal = stringLiteral(idExpr);
      if (literal !== null) {
        if (!byId.has(literal)) gaps.push(`${file}: registered id ${literal} not in inventory`);
      } else if (idExpr.startsWith('`')) {
        const prefix = idExpr.slice(1).split('${')[0] ?? '';
        if (!accountedTemplates.has(prefix))
          gaps.push(`${file}: unaccounted template registration ${idExpr}`);
      } else if (idExpr === 'id') {
        // Tuple tables and EDITOR_ACTION_COMMANDS destructure the id;
        // the registry implementation itself forwards its argument.
        const before = text.slice(Math.max(0, (match.index ?? 0) - 300), match.index ?? 0);
        if (!/\.map\(\(\[id[,\]]/.test(before) && file !== 'packages/lib/src/keybindings.ts')
          gaps.push(`${file}: unaccounted shorthand id registration`);
      } else if (!catalogueIdExpressions.has(idExpr)) {
        gaps.push(`${file}: unaccounted id expression ${idExpr}`);
      }
    }
  }
  // Every VS Code alias must run a target the inventory defines.
  for (const alias of VSCODE_COMMAND_ALIASES)
    if (!byId.has(alias.targetId))
      gaps.push(`vscode alias ${alias.id} targets absent command ${alias.targetId}`);
  if (gaps.length > 0)
    throw new Error(`requirements-inventories: commands inventory incomplete:\n${gaps.join('\n')}`);

  return [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
}

export interface SettingEntry {
  section: string;
  key: string;
  label: string;
  type: string;
  defaultValue: string;
  description: string;
}

export function collectSettings(): SettingEntry[] {
  const doc = parseYaml(readFileSync(path.join(root, 'settings.yaml'), 'utf8')) as {
    sections: Array<{
      id: string;
      title: string;
      fields: Array<Record<string, unknown>>;
    }>;
  };
  const entries: SettingEntry[] = [];
  for (const section of doc.sections) {
    for (const field of section.fields ?? []) {
      entries.push({
        section: `${section.title} (${section.id})`,
        key: String(field.key ?? ''),
        label: String(field.label ?? ''),
        type: String(field.type ?? ''),
        defaultValue: JSON.stringify(field.default ?? null),
        description: String(field.description ?? ''),
      });
    }
  }
  return entries;
}

// --- tRPC static composition following -------------------------------------

type Imports = Map<string, { target: string | null; original: string }>;

function resolveModule(spec: string, fromFile: string): string | null {
  let base: string;
  if (spec.startsWith('.')) base = path.resolve(path.dirname(fromFile), spec);
  else if (spec.startsWith('@dockflow/client/'))
    base = path.join(root, 'packages/client/src', spec.slice('@dockflow/client/'.length));
  else if (spec.startsWith('@dockflow/lib/'))
    base = path.join(root, 'packages/lib/src', spec.slice('@dockflow/lib/'.length));
  else if (spec.startsWith('@/')) base = path.join(root, 'packages/client/src', spec.slice(2));
  else return null;
  for (const candidate of [
    `${base}.ts`,
    `${base}.tsx`,
    path.join(base, 'index.ts'),
    path.join(base, 'index.tsx'),
    base,
  ]) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

function stripComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
}

function parseImports(text: string, file: string): Imports {
  const imports: Imports = new Map();
  const addList = (list: string, spec: string, prefix = '') => {
    const target = resolveModule(spec, file);
    for (const raw of list.split(',')) {
      const part = raw.trim().replace(/^type\s+/, '');
      if (!part) continue;
      const [original, alias] = part.includes(' as ')
        ? part.split(' as ').map((s) => s.trim())
        : [part, part];
      imports.set(`${prefix}${alias}`, { target, original: original ?? part });
    }
  };
  for (const match of text.matchAll(/import\s+(?:type\s+)?\{([^}]+)\}\s+from\s+'([^']+)'/g))
    addList(match[1] ?? '', match[2] ?? '');
  for (const match of text.matchAll(/export\s+(?:type\s+)?\{([^}]+)\}\s+from\s+'([^']+)'/g))
    addList(match[1] ?? '', match[2] ?? '', 'export:');
  return imports;
}

function matchBrace(text: string, start: number): number {
  let depth = 0;
  let quote: string | null = null;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const char = text[i] ?? '';
    if (quote) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === quote) quote = null;
    } else if (char === "'" || char === '"' || char === '`') quote = char;
    else if (char === '{') depth++;
    else if (char === '}') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return text.length - 1;
}

function splitTopLevel(body: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let escaped = false;
  let start = 0;
  for (let i = 0; i < body.length; i++) {
    const char = body[i] ?? '';
    if (quote) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === quote) quote = null;
    } else if (char === "'" || char === '"' || char === '`') quote = char;
    else if ('{[('.includes(char)) depth++;
    else if ('}])'.includes(char)) depth--;
    else if (char === ',' && depth === 0) {
      parts.push(body.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(body.slice(start));
  return parts.map((part) => part.trim()).filter(Boolean);
}

export interface ProcedureEntry {
  path: string;
  type: string;
}

const fileCache = new Map<string, { text: string; imports: Imports }>();
function loadFile(file: string): { text: string; imports: Imports } {
  const cached = fileCache.get(file);
  if (cached) return cached;
  const text = stripComments(readFileSync(file, 'utf8'));
  const loaded = { text, imports: parseImports(text, file) };
  fileCache.set(file, loaded);
  return loaded;
}

function expandBody(
  file: string,
  body: string,
  imports: Imports,
  seen: Set<string>,
  prefix: string,
  out: ProcedureEntry[],
): void {
  for (const entry of splitTopLevel(body)) {
    if (entry.startsWith('...')) {
      expandExpr(file, entry.slice(3).trim(), imports, seen, prefix, out);
      continue;
    }
    const shorthand = entry.match(/^([A-Za-z_$][\w$]*)$/);
    if (shorthand) {
      const key = shorthand[1] ?? '';
      expandExpr(file, key, imports, seen, prefix ? `${prefix}.${key}` : key, out);
      continue;
    }
    const match = entry.match(/^(?:'([^']+)'|"([^"]+)"|([A-Za-z_$][\w$]*))\s*:\s*([\s\S]*)$/);
    if (!match) {
      out.push({ path: prefix, type: `unresolved:entry ${entry.slice(0, 60)}` });
      continue;
    }
    const key = match[1] ?? match[2] ?? match[3] ?? '';
    const expr = (match[4] ?? '').trim();
    const full = prefix ? `${prefix}.${key}` : key;
    if (
      /^(?:t\.)?router\s*\(/.test(expr) ||
      expr.startsWith('{') ||
      /^[A-Za-z_$][\w$]*$/.test(expr) ||
      /^[A-Za-z_$][\w$]*\.[A-Za-z_$][\w$]*$/.test(expr) ||
      /mergeRouters\s*\(/.test(expr) ||
      /^create[A-Za-z]*Router\s*\(/.test(expr)
    ) {
      expandExpr(file, expr, imports, seen, full, out);
    } else if (/\.(query|mutation|subscription)\s*\(/.test(expr) || /Procedure\b/.test(expr)) {
      out.push({
        path: full,
        type: expr.includes('.mutation(')
          ? 'mutation'
          : expr.includes('.subscription(')
            ? 'subscription'
            : 'query',
      });
    } else {
      out.push({ path: full, type: `unresolved:${expr.slice(0, 60)}` });
    }
  }
}

function expandExpr(
  file: string,
  expr: string,
  imports: Imports,
  seen: Set<string>,
  prefix: string,
  out: ProcedureEntry[],
): void {
  const trimmed = expr.trim();
  if (/^(?:t\.)?router\s*\(\s*\{/.test(trimmed)) {
    const start = trimmed.indexOf('{');
    expandBody(
      file,
      trimmed.slice(start + 1, matchBrace(trimmed, start)),
      imports,
      seen,
      prefix,
      out,
    );
    return;
  }
  if (trimmed.startsWith('{')) {
    expandBody(file, trimmed.slice(1, matchBrace(trimmed, 0)), imports, seen, prefix, out);
    return;
  }
  const merge = trimmed.match(/^(?:t\.)?mergeRouters\s*\(([\s\S]*)\)\s*$/);
  if (merge) {
    for (const part of splitTopLevel(merge[1] ?? ''))
      expandExpr(file, part, imports, seen, prefix, out);
    return;
  }
  const factory = trimmed.match(/^(create[A-Za-z]*Router)\s*\(/);
  if (factory) {
    const name = factory[1] ?? '';
    const imported = imports.get(name);
    expandFactory(imported?.target ?? file, imported?.original ?? name, prefix, out, seen);
    return;
  }
  const member = trimmed.match(/^([A-Za-z_$][\w$]*)\.([A-Za-z_$][\w$]*)$/);
  if (member) {
    const inner: ProcedureEntry[] = [];
    expandExpr(file, member[1] ?? '', imports, seen, '', inner);
    const found = inner.find((entry) => entry.path === member[2]);
    out.push({ path: prefix, type: found?.type ?? `unresolved:${trimmed}` });
    return;
  }
  const ident = trimmed.match(/^([A-Za-z_$][\w$]*)$/);
  if (ident) {
    const name = ident[1] ?? '';
    const imported = imports.get(name);
    if (imported?.target) expandNamed(imported.target, imported.original, prefix, out, seen);
    else expandNamed(file, name, prefix, out, seen);
    return;
  }
  out.push({ path: prefix, type: `unresolved:${trimmed.slice(0, 60)}` });
}

function expandFactory(
  file: string,
  name: string,
  prefix: string,
  out: ProcedureEntry[],
  seen: Set<string>,
): void {
  const { text, imports } = loadFile(file);
  const fn = text.search(new RegExp(`function\\s+${name}\\s*\\(`));
  const returned = fn >= 0 ? text.slice(fn).search(/return\s+(?:t\.)?router\s*\(\s*\{/) : -1;
  if (fn < 0 || returned < 0) {
    out.push({ path: prefix, type: `unresolved:factory ${name}` });
    return;
  }
  const start = text.indexOf('{', fn + returned);
  expandBody(file, text.slice(start + 1, matchBrace(text, start)), imports, seen, prefix, out);
}

const namedCache = new Map<string, ProcedureEntry[]>();

function expandNamed(
  file: string,
  name: string,
  prefix: string,
  out: ProcedureEntry[],
  seen: Set<string>,
): void {
  const cacheKey = `${file}:${name}`;
  const cached = namedCache.get(cacheKey);
  if (cached) {
    for (const entry of cached)
      out.push({ path: prefix ? `${prefix}.${entry.path}` : entry.path, type: entry.type });
    return;
  }
  const seenKey = `${file}:${name}:${prefix}`;
  if (seen.has(seenKey)) return;
  const nextSeen = new Set(seen).add(seenKey);
  const local: ProcedureEntry[] = [];
  expandNamedInner(file, name, '', local, nextSeen);
  namedCache.set(cacheKey, local);
  for (const entry of local)
    out.push({ path: prefix ? `${prefix}.${entry.path}` : entry.path, type: entry.type });
}

function expandNamedInner(
  file: string,
  name: string,
  prefix: string,
  out: ProcedureEntry[],
  nextSeen: Set<string>,
): void {
  const { text, imports } = loadFile(file);
  const declaration = text.match(new RegExp(`(?:export\\s+)?const\\s+${name}\\s*(?::[^=]+)?=\\s*`));
  if (!declaration || declaration.index === undefined) {
    const reexport = imports.get(`export:${name}`);
    if (reexport?.target) {
      expandNamed(reexport.target, reexport.original, prefix, out, nextSeen);
      return;
    }
    for (const match of text.matchAll(/export\s+\*\s+from\s+'([^']+)'/g)) {
      const target = resolveModule(match[1] ?? '', file);
      if (!target) continue;
      const before = out.length;
      expandNamed(target, name, prefix, out, nextSeen);
      // A star re-export that does not define the name adds one
      // unresolved marker; drop it and keep looking.
      const added = out.slice(before);
      if (added.length === 1 && added[0]?.type.startsWith('unresolved')) {
        out.length = before;
        continue;
      }
      return;
    }
    out.push({ path: prefix, type: `unresolved:${name}` });
    return;
  }
  const rest = text.slice(declaration.index + declaration[0].length).trim();
  if (/^[a-zA-Z]+Procedure\b/.test(rest)) {
    out.push({ path: prefix, type: /\.mutation\s*\(/.test(rest) ? 'mutation' : 'query' });
  } else if (/^(?:t\.)?router\s*\(/.test(rest) || rest.startsWith('{')) {
    expandExpr(file, rest, imports, nextSeen, prefix, out);
  } else {
    const semi = rest.indexOf(';');
    expandExpr(file, semi >= 0 ? rest.slice(0, semi) : rest, imports, nextSeen, prefix, out);
  }
}

let proceduresCache: ProcedureEntry[] | null = null;
export function collectProcedures(): ProcedureEntry[] {
  if (proceduresCache) return proceduresCache;
  const out: ProcedureEntry[] = [];
  expandNamed(path.join(root, 'packages/server/src/trpc.ts'), 'appRouter', '', out, new Set());
  const byPath = new Map<string, ProcedureEntry>();
  for (const entry of out) byPath.set(entry.path, entry);
  proceduresCache = [...byPath.values()].sort((a, b) => a.path.localeCompare(b.path));
  return proceduresCache;
}

export interface FileTypeEntry {
  extension: string;
  family: string;
  /** Panel an explorer open actually routes to today. */
  opensIn: string;
}

/** Advertised file-type sets, derived from the canonical registry. */
export function collectFileTypes(): FileTypeEntry[] {
  return FILE_TYPE_FAMILIES.flatMap((family) =>
    family.extensions.map((extension) => ({
      extension,
      family: family.panel,
      opensIn: routeForPath(`file.${extension}`),
    })),
  );
}

// --- Rendering ---------------------------------------------------------------

/** What actually runs a command, per its defining source (#1773):
 * a row must never imply a palette handler that does not exist. */
export function handlerFor(command: CommandEntry): string {
  const sources = command.source.split(', ');
  if (sources.includes('document catalogue'))
    return 'editor dispatch; registry handler while the document editor is mounted and focused';
  if (sources.includes('pdf catalogue')) return 'PDF viewer key handler (panel-scoped)';
  if (sources.includes('video hotkey catalogue')) return 'video dispatcher action';
  if (sources.includes('video menu catalogue')) {
    const item = VIDEO_MENU_ITEMS.find((entry) => entry.commandId === command.id);
    const plan = item ? videoMenuCommandPlan(item) : null;
    if (plan?.kind === 'reveal') return `reveal-only: reveals the ${plan.section} sidebar section`;
    if (plan?.kind === 'close') return 'closes the video panel';
    if (plan?.kind === 'action') return `video dispatcher action ${plan.action}`;
  }
  if (sources.includes('vscode alias catalogue')) return 'alias: runs its target command';
  if (sources.includes('dynamic registry')) return 'dynamic handler minted from user data';
  if (sources.includes('editor action catalogue')) return 'code editor action handler';
  return 'registry handler';
}

function renderCommands(commands: CommandEntry[]): string {
  const lines = [
    '# Native commands inventory',
    '',
    'Generated by `.dev/scripts/requirements-inventories.ts` from the command',
    'catalogues, the keybinding registry objects, and the tuple-, template-',
    'and range-generated registrations in code. Do not edit by hand: a',
    'command that exists in code is defined here with its label, category,',
    'and default binding; a command with no row here does not exist, and a',
    'row here with no handler is a dead command to wire or delete. Rows',
    'whose id is a pattern (`tasks.run.*`, `symbol.<path>:<line>`) are',
    'dynamic families: one command per workspace task/symbol, minted from',
    'user data at runtime under that pattern. Requirement: every listed',
    'command runs its labelled behaviour from the palette, its',
    'menu/toolbar surface, and its binding when one is listed; aliases run',
    'their target command, and every alias target is itself listed. The',
    'Handler column states what actually runs each command: document',
    'catalogue commands dispatch in the mounted document editor, PDF',
    'commands are panel-scoped viewer shortcuts, and video menu commands',
    'marked reveal-only only reveal their sidebar section — they do not',
    'run the named operation.',
    '',
    '| Command | Label | Category | Default binding | Source | Handler |',
    '| --- | --- | --- | --- | --- | --- |',
  ];
  for (const c of commands)
    lines.push(
      `| \`${c.id}\` | ${escapeCell(c.label)} | ${escapeCell(c.category)} | ${c.binding ? `\`${escapeCell(c.binding)}\`` : ''} | ${escapeCell(c.source)} | ${escapeCell(handlerFor(c))} |`,
    );
  return `${lines.join('\n')}\n`;
}

function renderSettings(settings: SettingEntry[]): string {
  const lines = [
    '# Settings inventory',
    '',
    'Generated by `.dev/scripts/requirements-inventories.ts` from',
    '`settings.yaml`, the canonical settings schema. Do not edit by hand.',
    'Requirement: every listed key renders in its section with its label,',
    'type, and default, persists per account, and changes the behaviour its',
    'description names; a key that changes nothing is a dead-setting bug.',
    '',
    '| Section | Key | Label | Type | Default | Description |',
    '| --- | --- | --- | --- | --- | --- |',
  ];
  for (const s of settings)
    lines.push(
      `| ${escapeCell(s.section)} | \`${s.key}\` | ${escapeCell(s.label)} | ${escapeCell(s.type)} | \`${escapeCell(s.defaultValue)}\` | ${escapeCell(s.description)} |`,
    );
  return `${lines.join('\n')}\n`;
}

function renderFileTypes(fileTypes: FileTypeEntry[]): string {
  const lines = [
    '# File types inventory',
    '',
    'Generated by `.dev/scripts/requirements-inventories.ts` from',
    '`FILE_TYPE_FAMILIES`, the canonical file-type registry. Do not edit',
    'by hand. Requirement: advertised equals openable — every listed',
    'extension is advertised for its family (file-picker accept and scan',
    'sets derive from the same registry) and opens via the listed',
    'explorer route; an extension with no row is not advertised for any',
    'family, and a format that cannot open in its family panel is not',
    'listed as readable there. Music, video and image rows open in the',
    'editor from the explorer until a path handoff loads them into',
    'their panel; the registry records that route honestly instead of',
    'claiming a panel route that loads nothing.',
    '',
    '| Extension | Family | Explorer opens in |',
    '| --- | --- | --- |',
  ];
  for (const entry of fileTypes)
    lines.push(`| \`.${entry.extension}\` | ${entry.family} | ${entry.opensIn} |`);
  return `${lines.join('\n')}\n`;
}

function renderProcedures(procedures: ProcedureEntry[]): string {
  const namespaces = [...new Set(procedures.map((p) => p.path.split('.')[0] ?? ''))].sort();
  const lines = [
    '# tRPC inventory',
    '',
    'Generated by `.dev/scripts/requirements-inventories.ts` by following',
    'the `appRouter` composition statically. Do not edit by hand.',
    'Requirement: every listed procedure exists under its namespace with',
    'its type, requires the session its router declares, is scoped to the',
    'owning account/workspace, and is projected to MCP with the same',
    'permissions and confirmation gates as the human path. Behaviour per',
    'procedure lives in the owning requirements checklist.',
    '',
    `Namespaces: ${namespaces.map((n) => `\`${n}\``).join(', ')}.`,
    '',
    '| Procedure | Type |',
    '| --- | --- |',
  ];
  for (const p of procedures) lines.push(`| \`${p.path}\` | ${p.type} |`);
  return `${lines.join('\n')}\n`;
}

/** Entry key of a table body row: the named cells, backticks stripped. */
function cellKey(cells: number[]): (line: string) => string | null {
  return (line) => {
    const parts = line.split(/(?<!\\)\|/).map((part) => part.trim().replace(/`/g, ''));
    const key = cells.map((cell) => parts[cell] ?? '').join(':');
    return key.replace(/:/g, '') ? key : null;
  };
}

const ENTRY_KEYS: Record<string, (line: string) => string | null> = {
  'commands-inventory.md': cellKey([1]),
  'settings-inventory.md': cellKey([2]),
  'trpc-inventory.md': cellKey([1]),
  'file-types-inventory.md': cellKey([2, 1]),
};

/**
 * Re-attach existing req id carriers: heading, intro, namespaces and
 * table-header carriers by position, and every entry row's carrier by
 * its entry key, so an id travels with its entry across label edits
 * and reordering. A new entry renders without a carrier; `--write`
 * allocates one through the canonical allocator.
 */
export function withCarriers(
  content: string,
  existing: string,
  keyOf: (line: string) => string | null = cellKey([1]),
): string {
  if (!existing.includes('<!-- req:')) return content;
  let heading = '';
  let intro = '';
  let namespaces = '';
  let table = '';
  const rows = new Map<string, string>();
  for (const line of existing.split('\n')) {
    const carrier = line.match(/<!-- req:[a-z0-9-]+ -->/)?.[0];
    if (!carrier) continue;
    if (line.startsWith('# ')) heading = carrier;
    else if (line.startsWith('Generated by')) intro = carrier;
    else if (line.startsWith('Namespaces:')) namespaces = carrier;
    else if (/^<!-- req:/.test(line.trim())) table = carrier;
    else if (line.trimStart().startsWith('|')) {
      const key = keyOf(line);
      if (key) rows.set(key, carrier);
    }
  }
  const lines = content.split('\n');
  const out: string[] = [];
  let inTable = false;
  let pastSeparator = false;
  for (const line of lines) {
    if (line.startsWith('# ') && heading) out.push(`${line} ${heading}`);
    else if (line.startsWith('Generated by') && intro) out.push(`${line} ${intro}`);
    else if (line.startsWith('Namespaces:') && namespaces) out.push(`${line} ${namespaces}`);
    else if (line.trimStart().startsWith('|')) {
      if (!inTable) {
        inTable = true;
        if (table) out.push(table, '');
        out.push(line);
      } else if (!pastSeparator) {
        pastSeparator = line.includes('---');
        out.push(line);
      } else {
        const key = keyOf(line);
        const carrier = key ? rows.get(key) : undefined;
        out.push(carrier ? `${line} ${carrier}` : line);
      }
    } else out.push(line);
  }
  return out.join('\n');
}

export function renderInventories(existing: Record<string, string> = {}): Record<string, string> {
  const rendered: Record<string, string> = {
    'commands-inventory.md': renderCommands(collectCommands()),
    'settings-inventory.md': renderSettings(collectSettings()),
    'trpc-inventory.md': renderProcedures(collectProcedures()),
    'file-types-inventory.md': renderFileTypes(collectFileTypes()),
  };
  for (const [name, content] of Object.entries(rendered))
    rendered[name] = withCarriers(content, existing[name] ?? '', ENTRY_KEYS[name]);
  return rendered;
}

export function inventoryCounts(): {
  commands: number;
  settings: number;
  procedures: number;
  fileTypes: number;
} {
  return {
    commands: collectCommands().length,
    settings: collectSettings().length,
    procedures: collectProcedures().length,
    fileTypes: collectFileTypes().length,
  };
}

export const INVENTORY_FILES = [
  'commands-inventory.md',
  'settings-inventory.md',
  'trpc-inventory.md',
  'file-types-inventory.md',
] as const;

if (import.meta.main) {
  const write = process.argv.includes('--write');
  const existing: Record<string, string> = {};
  for (const name of INVENTORY_FILES) {
    const file = path.join(root, '.agents/requirements', name);
    if (existsSync(file)) existing[name] = readFileSync(file, 'utf8');
  }
  const rendered = renderInventories(existing);
  const procedures = collectProcedures();
  const unresolved = procedures.filter((p) => p.type.startsWith('unresolved'));
  let failures = 0;
  for (const entry of unresolved) {
    failures++;
    console.error(
      `requirements-inventories: FAIL unresolved procedure ${entry.path}: ${entry.type}`,
    );
  }
  if (write) {
    // Allocate ids for new entries through the canonical allocator,
    // with the whole corpus reserved so ids never collide.
    const sources = new Map(
      listRequirementsFiles(root).map((file) => [
        file,
        readFileSync(path.join(root, file), 'utf8'),
      ]),
    );
    for (const [name, content] of Object.entries(rendered))
      sources.set(`.agents/requirements/${name}`, content);
    const { changed } = assignMissingIds(sources);
    for (const name of INVENTORY_FILES) {
      const allocated = changed.get(`.agents/requirements/${name}`);
      if (allocated) rendered[name] = allocated;
    }
  }
  for (const [name, content] of Object.entries(rendered)) {
    const file = path.join(root, '.agents/requirements', name);
    if (write) {
      writeFileSync(file, content);
    } else if (!existsSync(file) || readFileSync(file, 'utf8') !== content) {
      failures++;
      console.error(
        `requirements-inventories: FAIL .agents/requirements/${name} is stale; run bun .dev/scripts/requirements-inventories.ts --write`,
      );
    }
  }
  if (failures === 0) {
    console.log(
      `requirements-inventories: ok — ${procedures.length} procedures, inventories current`,
    );
  }
  process.exit(failures === 0 ? 0 : 1);
}
