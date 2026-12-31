/**
 * Generated requirement inventories (issue #1817): native commands,
 * settings sections/keys, and tRPC namespaces/procedures, derived from
 * the canonical registries so requirements define these surfaces
 * exactly instead of restating a subset.
 *
 * Sources of truth:
 * - Commands: the pure command catalogues (Document, KiCad, CAD, Video
 *   menus/hotkeys, Music, editor actions, debug, VS Code aliases)
 *   imported as data, plus every inline registry object
 *   (`id`/`label`/`category`/`defaultBinding`) in client/lib/plugins.
 * - Settings: `settings.yaml` sections and fields.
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
import { PCB_COMMANDS } from '../../packages/client/src/lib/kicad/customisation';
import { MUSIC_COMMANDS } from '../../packages/client/src/lib/music-shell';
import { VIDEO_HOTKEYS } from '../../packages/client/src/lib/video-hotkeys';
import { VIDEO_MENU_ITEMS } from '../../packages/client/src/lib/video-menus';
import { CAD_COMMANDS } from '../../plugins/cad/functions/customisation';
import { EDITOR_ACTION_COMMANDS } from '../../plugins/code/functions/editor-actions';
import { VSCODE_COMMAND_ALIASES } from '../../plugins/code/functions/vscode-command-aliases';
import { DOCUMENT_SHORTCUTS } from '../../plugins/document/functions/keyboard-shortcut-catalogue';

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

  // Inline registry objects anywhere in the client/lib/plugin trees.
  const files = execFileSync(
    'git',
    ['grep', '-l', 'category:', '--', 'packages/client/src', 'packages/lib/src', 'plugins'],
    { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  )
    .split('\n')
    .filter((file) => /\.(ts|tsx)$/.test(file));
  const pattern =
    /id:\s*'([^']+)'\s*,\s*\n?\s*label:\s*'([^']*)'\s*,\s*\n?\s*category:\s*'([^']*)'(?:\s*,\s*\n?\s*defaultBinding:\s*'([^']*)')?/g;
  for (const file of files) {
    const text = readFileSync(path.join(root, file), 'utf8');
    for (const match of text.matchAll(pattern)) {
      // Registry command ids are namespaced (`workbench.…`); unnamespaced
      // id/label/category objects are templates and samples, not commands.
      if (!(match[1] ?? '').includes('.')) continue;
      add({
        id: match[1] ?? '',
        label: match[2] ?? '',
        category: match[3] ?? '',
        binding: (match[4] ?? '').replace(/\\\\/g, '\\'),
        source: 'registry',
      });
    }
  }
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

// --- Rendering ---------------------------------------------------------------

function renderCommands(commands: CommandEntry[]): string {
  const lines = [
    '# Native commands inventory',
    '',
    'Generated by `.dev/scripts/requirements-inventories.ts` from the command',
    'catalogues and the keybinding registry objects in code. Do not edit by',
    'hand: a command that exists in code is defined here with its label,',
    'category, and default binding; a command with no row here does not',
    'exist, and a row here with no handler is a dead command to wire or',
    'delete. Requirement: every listed command runs its labelled behaviour',
    'from the palette, its menu/toolbar surface, and its binding when one',
    'is listed; aliases run their target command.',
    '',
    '| Command | Label | Category | Default binding | Source |',
    '| --- | --- | --- | --- | --- |',
  ];
  for (const c of commands)
    lines.push(
      `| \`${c.id}\` | ${escapeCell(c.label)} | ${escapeCell(c.category)} | ${c.binding ? `\`${escapeCell(c.binding)}\`` : ''} | ${escapeCell(c.source)} |`,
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

/** Re-attach existing req id carriers (heading, intro, namespaces, table). */
export function withCarriers(content: string, existing: string): string {
  const carriers = [...existing.matchAll(/<!-- req:[a-z0-9-]+ -->/g)].map((m) => m[0]);
  if (carriers.length === 0) return content;
  const lines = content.split('\n');
  let next = 0;
  const take = () => carriers[next++] ?? '';
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    if (line.startsWith('# ')) lines[i] = `${line} ${take()}`;
    else if (line.startsWith('Generated by')) lines[i] = `${line} ${take()}`;
    else if (line.startsWith('Namespaces:')) lines[i] = `${line} ${take()}`;
    else if (line.startsWith('| ')) {
      lines.splice(i, 0, take(), '');
      break;
    }
  }
  return lines.join('\n');
}

export function renderInventories(existing: Record<string, string> = {}): Record<string, string> {
  const rendered: Record<string, string> = {
    'commands-inventory.md': renderCommands(collectCommands()),
    'settings-inventory.md': renderSettings(collectSettings()),
    'trpc-inventory.md': renderProcedures(collectProcedures()),
  };
  for (const [name, content] of Object.entries(rendered))
    rendered[name] = withCarriers(content, existing[name] ?? '');
  return rendered;
}

export function inventoryCounts(): { commands: number; settings: number; procedures: number } {
  return {
    commands: collectCommands().length,
    settings: collectSettings().length,
    procedures: collectProcedures().length,
  };
}

if (import.meta.main) {
  const write = process.argv.includes('--write');
  const existing: Record<string, string> = {};
  for (const name of ['commands-inventory.md', 'settings-inventory.md', 'trpc-inventory.md']) {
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
