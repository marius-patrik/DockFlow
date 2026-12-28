/**
 * Vector accessibility depth (parity §24, slice 30): keyboard object
 * navigation, accessibility tree, localised announcements, alt-text audit,
 * contrast presets, keyboard path editing, comment-pin list model.
 * Pure functions over the document model; panel + server share them.
 */
import type { Artboard, LayerDef, Subpath, VectorNode } from './model';

export type A11yLocale = 'en' | 'cs' | 'sk';
export type A11yRole =
  'document' | 'artboard' | 'layer' | 'img' | 'group' | 'text' | 'link' | 'presentation';

export interface A11yTreeNode {
  id: string;
  role: A11yRole;
  name: string;
  kind: string;
  hidden: boolean;
  locked: boolean;
  decorative: boolean;
  children: A11yTreeNode[];
}

export interface NavStop {
  id: string;
  name: string;
  kind: string;
  layerId: string | null;
  depth: number;
  position: number;
  total: number;
}

interface DocShape {
  name?: string;
  artboards?: Artboard[];
  layers?: LayerDef[];
  nodes?: VectorNode[];
}

function nodeAlt(node: VectorNode): string {
  return 'altText' in node && typeof node.altText === 'string' ? node.altText.trim() : '';
}
function nodeDecorative(node: VectorNode): boolean {
  return 'decorative' in node && node.decorative === true;
}
function nodeRole(node: VectorNode): A11yRole {
  if (nodeDecorative(node)) return 'presentation';
  if ('hyperlink' in node && node.hyperlink) return 'link';
  if (node.kind === 'group') return 'group';
  if (node.kind === 'text') return 'text';
  return 'img';
}
export function accessibleName(node: VectorNode): string {
  const alt = nodeAlt(node);
  if (alt) return alt;
  if (node.kind === 'text' && 'text' in node && typeof node.text === 'string' && node.text.trim())
    return node.text.trim().slice(0, 80);
  return node.name?.trim() || node.kind;
}

function treeNode(node: VectorNode): A11yTreeNode {
  const children = node.kind === 'group' ? node.children.map(treeNode) : [];
  return {
    id: node.id,
    role: nodeRole(node),
    name: accessibleName(node),
    kind: node.kind,
    hidden: !node.visible || nodeDecorative(node),
    locked: node.locked,
    decorative: nodeDecorative(node),
    children,
  };
}

/** Accessibility tree mirroring layers-panel order (first layer = topmost). */
export function accessibilityTree(doc: DocShape): A11yTreeNode {
  const layers = doc.layers ?? [];
  const nodes = doc.nodes ?? [];
  const layerChildren: A11yTreeNode[] = layers.map((layer) => ({
    id: layer.id,
    role: 'layer' as const,
    name: layer.name,
    kind: 'layer',
    hidden: !layer.visible,
    locked: layer.locked,
    decorative: false,
    // Panel order within a layer is reverse paint order.
    children: nodes
      .filter((n) => ('layerId' in n ? n.layerId : undefined) === layer.id)
      .slice()
      .reverse()
      .map(treeNode),
  }));
  const unlayered = nodes
    .filter((n) => !('layerId' in n && n.layerId && layers.some((l) => l.id === n.layerId)))
    .slice()
    .reverse()
    .map(treeNode);
  const artboards: A11yTreeNode[] = (doc.artboards ?? []).map((board) => ({
    id: board.id,
    role: 'artboard' as const,
    name: board.altText?.trim() || board.name,
    kind: 'artboard',
    hidden: false,
    locked: false,
    decorative: false,
    children: [],
  }));
  return {
    id: 'document',
    role: 'document',
    name: doc.name?.trim() || 'Untitled',
    kind: 'document',
    hidden: false,
    locked: false,
    decorative: false,
    children: [...artboards, ...layerChildren, ...unlayered],
  };
}

/** Tab stops: visible, unlocked, non-template nodes in panel order. */
export function keyboardNavStops(doc: DocShape): NavStop[] {
  const layers = doc.layers ?? [];
  const layerById = new Map(layers.map((l) => [l.id, l]));
  const ordered: { node: VectorNode; depth: number }[] = [];
  const pushNode = (node: VectorNode, depth: number) => {
    if (!node.visible) return;
    const layer = 'layerId' in node && node.layerId ? layerById.get(node.layerId) : undefined;
    if (layer && (!layer.visible || layer.template)) return;
    ordered.push({ node, depth });
    if (node.kind === 'group') for (const child of node.children) pushNode(child, depth + 1);
  };
  for (const layer of layers) {
    const inLayer = (doc.nodes ?? []).filter(
      (n) => ('layerId' in n ? n.layerId : undefined) === layer.id,
    );
    for (const node of inLayer.slice().reverse()) pushNode(node, 0);
  }
  const unlayered = (doc.nodes ?? []).filter(
    (n) => !('layerId' in n && n.layerId && layerById.has(n.layerId)),
  );
  for (const node of unlayered.slice().reverse()) pushNode(node, 0);
  const total = ordered.length;
  return ordered.map(({ node, depth }, i) => ({
    id: node.id,
    name: accessibleName(node),
    kind: node.kind,
    layerId: 'layerId' in node ? (node.layerId ?? null) : null,
    depth,
    position: i + 1,
    total,
  }));
}

export function navigateStops(
  stops: NavStop[],
  currentId: string | null,
  direction: 'next' | 'previous' | 'first' | 'last',
): NavStop | null {
  if (stops.length === 0) return null;
  if (direction === 'first') return stops[0] ?? null;
  if (direction === 'last') return stops[stops.length - 1] ?? null;
  const index = stops.findIndex((s) => s.id === currentId);
  if (index === -1)
    return direction === 'next' ? (stops[0] ?? null) : (stops[stops.length - 1] ?? null);
  const next =
    direction === 'next' ? (index + 1) % stops.length : (index - 1 + stops.length) % stops.length;
  return stops[next] ?? null;
}

/** Jump to next stop whose name starts with the letter (diacritics-folded). */
export function jumpToLetter(
  stops: NavStop[],
  currentId: string | null,
  letter: string,
): NavStop | null {
  const fold = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  const target = fold(letter).charAt(0);
  if (!target) return null;
  const start = stops.findIndex((s) => s.id === currentId);
  for (let step = 1; step <= stops.length; step++) {
    const stop = stops[(start + step + stops.length) % stops.length];
    if (stop && fold(stop.name).startsWith(target)) return stop;
  }
  return null;
}

const STRINGS: Record<A11yLocale, Record<string, string>> = {
  en: {
    selected: '{name}, {kind}, selected, {position} of {total}',
    tool: '{label} tool',
    colour: '{label} {value}',
    transform: '{name} at {x}, {y}, {width} by {height} points',
    artboard: 'Artboard {name}',
    layer: 'Layer {name}',
    error: 'Error: {message}',
    warning: 'Warning: {message}',
    info: '{message}',
    comment: 'Comment {position} of {total}, {state}: {text}',
    resolved: 'resolved',
    unresolved: 'unresolved',
    boundary: 'No more objects',
    anchor: 'Anchor {position} of {total} at {x}, {y}',
  },
  cs: {
    selected: '{name}, {kind}, vybráno, {position} z {total}',
    tool: 'Nástroj {label}',
    colour: '{label} {value}',
    transform: '{name} na {x}, {y}, {width} krát {height} bodů',
    artboard: 'Kreslicí plátno {name}',
    layer: 'Vrstva {name}',
    error: 'Chyba: {message}',
    warning: 'Varování: {message}',
    info: '{message}',
    comment: 'Komentář {position} z {total}, {state}: {text}',
    resolved: 'vyřešeno',
    unresolved: 'nevyřešeno',
    boundary: 'Žádné další objekty',
    anchor: 'Kotva {position} z {total} na {x}, {y}',
  },
  sk: {
    selected: '{name}, {kind}, vybrané, {position} z {total}',
    tool: 'Nástroj {label}',
    colour: '{label} {value}',
    transform: '{name} na {x}, {y}, {width} krát {height} bodov',
    artboard: 'Kresliace plátno {name}',
    layer: 'Vrstva {name}',
    error: 'Chyba: {message}',
    warning: 'Varovanie: {message}',
    info: '{message}',
    comment: 'Komentár {position} z {total}, {state}: {text}',
    resolved: 'vyriešené',
    unresolved: 'nevyriešené',
    boundary: 'Žiadne ďalšie objekty',
    anchor: 'Kotva {position} z {total} na {x}, {y}',
  },
};

export type AnnouncementEvent =
  | { type: 'selection'; name: string; kind: string; position: number; total: number }
  | { type: 'tool'; label: string }
  | { type: 'colour'; label: string; value: string }
  | { type: 'transform'; name: string; x: number; y: number; width: number; height: number }
  | { type: 'artboard'; name: string }
  | { type: 'layer'; name: string }
  | { type: 'message'; severity: 'error' | 'warning' | 'info'; message: string }
  | { type: 'comment'; position: number; total: number; resolved: boolean; text: string }
  | { type: 'boundary' }
  | { type: 'anchor'; position: number; total: number; x: number; y: number };

export function announce(event: AnnouncementEvent, locale: A11yLocale = 'en'): string {
  const table = STRINGS[locale] ?? STRINGS.en;
  const fill = (template: string, values: Record<string, string | number>) =>
    template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''));
  switch (event.type) {
    case 'selection':
      return fill(table.selected ?? '', event);
    case 'tool':
      return fill(table.tool ?? '', event);
    case 'colour':
      return fill(table.colour ?? '', event);
    case 'transform':
      return fill(table.transform ?? '', {
        name: event.name,
        x: Math.round(event.x),
        y: Math.round(event.y),
        width: Math.round(event.width),
        height: Math.round(event.height),
      });
    case 'artboard':
      return fill(table.artboard ?? '', event);
    case 'layer':
      return fill(table.layer ?? '', event);
    case 'message':
      return fill(table[event.severity] ?? '{message}', event);
    case 'comment':
      return fill(table.comment ?? '', {
        position: event.position,
        total: event.total,
        text: event.text,
        state: (event.resolved ? table.resolved : table.unresolved) ?? '',
      });
    case 'boundary':
      return table.boundary ?? '';
    case 'anchor':
      return fill(table.anchor ?? '', {
        position: event.position,
        total: event.total,
        x: Math.round(event.x),
        y: Math.round(event.y),
      });
  }
}

export interface AltFinding {
  id: string;
  severity: 'error' | 'warning';
  code: string;
  message: string;
}

export function altTextAudit(doc: DocShape): {
  total: number;
  withAlt: number;
  decorative: number;
  missing: number;
  findings: AltFinding[];
} {
  const findings: AltFinding[] = [];
  let total = 0;
  let withAlt = 0;
  let decorative = 0;
  const seenAlt = new Map<string, string>();
  const visit = (node: VectorNode) => {
    total++;
    const alt = nodeAlt(node);
    const isDecorative = nodeDecorative(node);
    if (isDecorative) decorative++;
    if (alt) withAlt++;
    if (isDecorative && alt)
      findings.push({
        id: node.id,
        severity: 'warning',
        code: 'decorative-with-alt',
        message: `"${node.name}" is decorative but has alt text; screen readers will skip it.`,
      });
    if (!isDecorative && !alt && (node.kind === 'image' || node.kind === 'group'))
      findings.push({
        id: node.id,
        severity: 'error',
        code: 'missing-alt',
        message: `"${node.name}" (${node.kind}) has no alt text.`,
      });
    if (alt && /^(image|picture|photo|graphic|obrázek|obrázok) of\b/i.test(alt))
      findings.push({
        id: node.id,
        severity: 'warning',
        code: 'redundant-alt',
        message: `Alt text for "${node.name}" starts redundantly; describe the content directly.`,
      });
    if (alt && /\.(png|jpe?g|svg|gif|webp|ai|psd)$/i.test(alt))
      findings.push({
        id: node.id,
        severity: 'warning',
        code: 'filename-alt',
        message: `Alt text for "${node.name}" looks like a filename.`,
      });
    if (alt.length > 150)
      findings.push({
        id: node.id,
        severity: 'warning',
        code: 'long-alt',
        message: `Alt text for "${node.name}" is ${alt.length} characters; keep under 150 or use a description.`,
      });
    if (alt) {
      const key = alt.toLowerCase();
      const prior = seenAlt.get(key);
      if (prior && prior !== node.id)
        findings.push({
          id: node.id,
          severity: 'warning',
          code: 'duplicate-alt',
          message: `Alt text for "${node.name}" duplicates another object.`,
        });
      else seenAlt.set(key, node.id);
    }
    if (node.kind === 'group') for (const child of node.children) visit(child);
  };
  for (const node of doc.nodes ?? []) visit(node);
  for (const board of doc.artboards ?? []) {
    if (!board.altText?.trim())
      findings.push({
        id: board.id,
        severity: 'warning',
        code: 'artboard-missing-alt',
        message: `Artboard "${board.name}" has no alt text for export tagging.`,
      });
  }
  return {
    total,
    withAlt,
    decorative,
    missing: findings.filter((f) => f.code === 'missing-alt').length,
    findings,
  };
}

function luminance(hex: string): number | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match?.[1]) return null;
  const value = Number.parseInt(match[1], 16);
  const channel = (shift: number) => {
    const c = ((value >> shift) & 0xff) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0);
}

export function contrastRatio(foreground: string, background: string): number | null {
  const a = luminance(foreground);
  const b = luminance(background);
  if (a === null || b === null) return null;
  const [hi, lo] = a >= b ? [a, b] : [b, a];
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
}

export interface ContrastPreset {
  id: string;
  label: string;
  guide: string;
  selection: string;
  anchor: string;
  onLight: number | null;
  onDark: number | null;
  passes: boolean;
}

const PRESET_DEFS = [
  {
    id: 'high-contrast',
    label: 'High contrast',
    guide: '#0000ff',
    selection: '#ff0000',
    anchor: '#000000',
  },
  {
    id: 'protanopia',
    label: 'Protanopia safe',
    guide: '#0072b2',
    selection: '#e69f00',
    anchor: '#000000',
  },
  {
    id: 'deuteranopia',
    label: 'Deuteranopia safe',
    guide: '#0072b2',
    selection: '#f0e442',
    anchor: '#000000',
  },
  {
    id: 'tritanopia',
    label: 'Tritanopia safe',
    guide: '#009e73',
    selection: '#cc79a7',
    anchor: '#000000',
  },
  {
    id: 'monochrome',
    label: 'Monochrome',
    guide: '#000000',
    selection: '#595959',
    anchor: '#ffffff',
  },
];

export function contrastPresets(): ContrastPreset[] {
  return PRESET_DEFS.map((preset) => {
    const onLight = contrastRatio(preset.selection, '#ffffff');
    const onDark = contrastRatio(preset.selection, '#1a1a1a');
    return {
      ...preset,
      onLight,
      onDark,
      passes: (onLight ?? 0) >= 3 || (onDark ?? 0) >= 3,
    };
  });
}

export function validateGuideColour(colour: string): {
  ok: boolean;
  onLight: number | null;
  onDark: number | null;
  message: string;
} {
  const onLight = contrastRatio(colour, '#ffffff');
  const onDark = contrastRatio(colour, '#1a1a1a');
  if (onLight === null)
    return { ok: false, onLight, onDark, message: 'Colour must be a #rrggbb hex value.' };
  const ok = onLight >= 3 || (onDark ?? 0) >= 3;
  return {
    ok,
    onLight,
    onDark,
    message: ok
      ? `Contrast ${onLight}:1 on light canvas, ${onDark}:1 on dark canvas.`
      : `Contrast ${onLight}:1 on light and ${onDark}:1 on dark canvas is below 3:1 for guides/selection.`,
  };
}

/** Keyboard-only path editing: nudge/set one anchor or handle. */
export function editAnchor(
  subpaths: Subpath[],
  subpathIndex: number,
  anchorIndex: number,
  edit:
    | { kind: 'nudge'; dx: number; dy: number; handle?: 'in' | 'out' }
    | { kind: 'set'; x: number; y: number; handle?: 'in' | 'out' },
): { subpaths: Subpath[]; announcement: string } | null {
  const subpath = subpaths[subpathIndex];
  const anchor = subpath?.anchors[anchorIndex];
  if (!subpath || !anchor) return null;
  const total = subpaths.reduce((sum, s) => sum + s.anchors.length, 0);
  const position =
    subpaths.slice(0, subpathIndex).reduce((sum, s) => sum + s.anchors.length, 0) + anchorIndex + 1;
  const target =
    edit.handle === 'in'
      ? (anchor.inHandle ?? anchor.point)
      : edit.handle === 'out'
        ? (anchor.outHandle ?? anchor.point)
        : anchor.point;
  const next =
    edit.kind === 'nudge'
      ? { x: target.x + edit.dx, y: target.y + edit.dy }
      : { x: edit.x, y: edit.y };
  const moved = { ...anchor };
  if (edit.handle === 'in') moved.inHandle = next;
  else if (edit.handle === 'out') moved.outHandle = next;
  else {
    const dx = next.x - anchor.point.x;
    const dy = next.y - anchor.point.y;
    moved.point = next;
    if (anchor.inHandle) moved.inHandle = { x: anchor.inHandle.x + dx, y: anchor.inHandle.y + dy };
    if (anchor.outHandle)
      moved.outHandle = { x: anchor.outHandle.x + dx, y: anchor.outHandle.y + dy };
  }
  const nextSubpaths = subpaths.map((s, i) =>
    i === subpathIndex
      ? { ...s, anchors: s.anchors.map((a, j) => (j === anchorIndex ? moved : a)) }
      : s,
  );
  return {
    subpaths: nextSubpaths,
    announcement: announce({ type: 'anchor', position, total, x: moved.point.x, y: moved.point.y }),
  };
}

export interface CommentPin {
  id: string;
  text: string;
  resolved: boolean;
  x: number;
  y: number;
}

export function commentPinList(
  pins: CommentPin[],
): (CommentPin & { position: number; total: number })[] {
  return pins.map((pin, i) => ({ ...pin, position: i + 1, total: pins.length }));
}

export function nextUnresolvedPin(pins: CommentPin[], currentId: string | null): CommentPin | null {
  if (pins.length === 0) return null;
  const start = pins.findIndex((p) => p.id === currentId);
  for (let step = 1; step <= pins.length; step++) {
    const pin = pins[(start + step + pins.length) % pins.length];
    if (pin && !pin.resolved) return pin;
  }
  return null;
}

export const ACCESSIBILITY_CATALOGUE = [
  { id: 'keyboard-navigation', label: 'Keyboard object navigation (Tab order)' },
  { id: 'accessibility-tree', label: 'Accessibility tree mirroring layers' },
  { id: 'announcements', label: 'Screen-reader announcements EN/CS/SK' },
  { id: 'alt-audit', label: 'Alt-text audit' },
  { id: 'contrast-presets', label: 'High-contrast / colour-vision presets' },
  { id: 'keyboard-path-editing', label: 'Keyboard-only anchor/handle editing' },
  { id: 'comment-pins', label: 'Comment pins keyboard list' },
] as const;
