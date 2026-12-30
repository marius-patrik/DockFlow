import { PCB_COMMANDS } from './part-02';
import type { MeasurementUnit, PcbHelpTopic, PcbPreferences } from './part-03';
import { formatMeasurement } from './part-03';

export const PCB_HELP_TOPICS: PcbHelpTopic[] = [
  {
    id: 'schematic-editor',
    title: 'Schematic editor manual',
    body: 'Placing symbols, wiring, labels, buses, hierarchy, annotation and ERC.',
    url: 'https://docs.kicad.org/9.0/en/eeschema/eeschema.html',
  },
  {
    id: 'pcb-editor',
    title: 'PCB editor manual',
    body: 'Placement, interactive routing, zones, design rules, DRC and length tuning.',
    url: 'https://docs.kicad.org/9.0/en/pcbnew/pcbnew.html',
  },
  {
    id: 'getting-started',
    title: 'Getting started with KiCad',
    body: 'The schematic-to-board workflow, libraries, footprints and fabrication outputs.',
    url: 'https://docs.kicad.org/9.0/en/getting_started_in_kicad/getting_started_in_kicad.html',
  },
  {
    id: 'hotkeys',
    title: 'Hotkey reference',
    body: 'KiCad-default hotkeys: A add symbol, W wire, L label, X route, V via, B fill zones, F8 update PCB.',
    url: 'https://docs.kicad.org/9.0/en/eeschema/eeschema.html#hotkeys',
  },
];

export const fold = (text: string): string =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export interface PcbHelpResult {
  kind: 'command' | 'topic';
  id: string;
  title: string;
  detail: string;
  score: number;
}

/** Diacritics-insensitive search over commands and manual topics. */
export function searchPcbHelp(query: string, limit = 12): PcbHelpResult[] {
  const needle = fold(query.trim());
  if (needle === '') return [];
  const results: PcbHelpResult[] = [];
  for (const command of PCB_COMMANDS) {
    const haystack = fold(
      `${command.label} ${command.description} ${command.keywords.join(' ')} ${command.editor} ${command.kicadBinding}`,
    );
    if (!haystack.includes(needle)) continue;
    const score = fold(command.label).startsWith(needle)
      ? 3
      : fold(command.label).includes(needle)
        ? 2
        : 1;
    results.push({
      kind: 'command',
      id: command.id,
      title: command.label,
      detail: `${command.editor} · ${command.description}`,
      score,
    });
  }
  for (const topic of PCB_HELP_TOPICS) {
    if (!fold(`${topic.title} ${topic.body}`).includes(needle)) continue;
    results.push({ kind: 'topic', id: topic.id, title: topic.title, detail: topic.body, score: 1 });
  }
  return results
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title))
    .slice(0, Math.max(1, limit));
}

export interface PcbOmnibarEntry {
  kind: 'symbol' | 'footprint' | 'net' | 'sheet' | 'command';
  id: string;
  label: string;
  description: string;
  group: string;
}

export interface PcbOmnibarIndex {
  symbols: Array<{ libId: string; description: string }>;
  footprints: Array<{ libId: string; description: string }>;
  nets: string[];
  sheets: string[];
}

/** Ranked omnibar entries across symbols, footprints, nets, sheets, commands. */
export function searchPcbOmnibar(
  index: PcbOmnibarIndex,
  query: string,
  limit = 18,
): PcbOmnibarEntry[] {
  const needle = fold(query.trim());
  const entries: Array<PcbOmnibarEntry & { score: number }> = [];
  const add = (entry: PcbOmnibarEntry) => {
    if (needle === '') {
      entries.push({ ...entry, score: 0 });
      return;
    }
    const label = fold(entry.label);
    if (!label.includes(needle) && !fold(entry.description).includes(needle)) return;
    entries.push({
      ...entry,
      score: label.startsWith(needle) ? 2 : label.includes(needle) ? 1 : 0,
    });
  };
  for (const symbol of index.symbols) {
    add({
      kind: 'symbol',
      id: `symbol:${symbol.libId}`,
      label: symbol.libId,
      description: symbol.description,
      group: 'Symbols',
    });
  }
  for (const footprint of index.footprints) {
    add({
      kind: 'footprint',
      id: `footprint:${footprint.libId}`,
      label: footprint.libId,
      description: footprint.description,
      group: 'Footprints',
    });
  }
  for (const net of index.nets) {
    add({ kind: 'net', id: `net:${net}`, label: net, description: 'Net', group: 'Nets' });
  }
  for (const sheet of index.sheets) {
    add({
      kind: 'sheet',
      id: `sheet:${sheet}`,
      label: sheet,
      description: 'Sheet',
      group: 'Sheets',
    });
  }
  for (const command of PCB_COMMANDS) {
    add({
      kind: 'command',
      id: `command:${command.id}`,
      label: command.label,
      description: `${command.editor} · ${command.description}`,
      group: 'Commands',
    });
  }
  return entries
    .sort((a, b) => b.score - a.score || a.label.localeCompare(b.label))
    .slice(0, Math.max(1, limit))
    .map(({ score: _score, ...entry }) => entry);
}

/* ------------------------------------------------------------------ */
/* Context-menu contributions                                          */
/* ------------------------------------------------------------------ */

export type PcbContextTargetType =
  | 'kicad-symbol'
  | 'kicad-wire'
  | 'kicad-label'
  | 'kicad-footprint'
  | 'kicad-pad'
  | 'kicad-track'
  | 'kicad-via'
  | 'kicad-zone'
  | 'kicad-net'
  | 'kicad-sheet'
  | 'kicad-canvas'
  | 'kicad-board-canvas';

export const PCB_CONTEXT_TARGETS: PcbContextTargetType[] = [
  'kicad-symbol',
  'kicad-wire',
  'kicad-label',
  'kicad-footprint',
  'kicad-pad',
  'kicad-track',
  'kicad-via',
  'kicad-zone',
  'kicad-net',
  'kicad-sheet',
  'kicad-canvas',
  'kicad-board-canvas',
];

/** Command ids offered for each right-click target type, in order. */
export function contextCommandIdsFor(target: string): string[] {
  switch (target) {
    case 'kicad-symbol':
      return [
        'kicad.schematic.editValue',
        'kicad.schematic.rotate',
        'kicad.schematic.mirrorX',
        'kicad.schematic.mirrorY',
        'kicad.schematic.duplicate',
        'kicad.schematic.copy',
        'kicad.schematic.cut',
        'kicad.schematic.delete',
      ];
    case 'kicad-wire':
    case 'kicad-label':
      return ['kicad.schematic.copy', 'kicad.schematic.cut', 'kicad.schematic.delete'];
    case 'kicad-footprint':
      return ['kicad.pcb.rotate', 'kicad.pcb.flip', 'kicad.pcb.delete'];
    case 'kicad-pad':
    case 'kicad-net':
      return ['kicad.pcb.route', 'kicad.pcb.via'];
    case 'kicad-track':
    case 'kicad-via':
    case 'kicad-zone':
      return ['kicad.pcb.delete', 'kicad.pcb.fillZones'];
    case 'kicad-sheet':
      return ['kicad.editor.schematic', 'kicad.annotate'];
    case 'kicad-canvas':
      return [
        'kicad.schematic.paste',
        'kicad.schematic.addSymbol',
        'kicad.schematic.wire',
        'kicad.schematic.label',
        'kicad.schematic.zoomFit',
        'kicad.editor.preferences',
      ];
    case 'kicad-board-canvas':
      return [
        'kicad.pcb.route',
        'kicad.pcb.via',
        'kicad.pcb.zone',
        'kicad.pcb.fillZones',
        'kicad.editor.preferences',
      ];
    default:
      return [];
  }
}

/* ------------------------------------------------------------------ */
/* Screen-reader announcements (EN/CS/SK)                              */
/* ------------------------------------------------------------------ */

export type AnnouncementLocale = 'en' | 'cs' | 'sk';

export const ANNOUNCEMENT_TEMPLATES: Record<
  AnnouncementLocale,
  { selected: string; cleared: string; net: string; marker: string; clean: string }
> = {
  en: {
    selected: 'Selected {label} at {x}, {y}',
    cleared: 'Selection cleared',
    net: 'Net {name}, {count} connections',
    marker: '{severity}: {message}',
    clean: '{check} clean, no markers',
  },
  cs: {
    selected: 'Vybráno {label} na {x}, {y}',
    cleared: 'Výběr zrušen',
    net: 'Síť {name}, {count} připojení',
    marker: '{severity}: {message}',
    clean: '{check} v pořádku, žádné značky',
  },
  sk: {
    selected: 'Vybrané {label} na {x}, {y}',
    cleared: 'Výber zrušený',
    net: 'Sieť {name}, {count} pripojení',
    marker: '{severity}: {message}',
    clean: '{check} v poriadku, žiadne značky',
  },
};

export const fillTemplate = (template: string, values: Record<string, string>): string =>
  template.replace(/\{(\w+)\}/g, (_match, key: string) => values[key] ?? '');

export const announcementLocale = (locale: string): AnnouncementLocale =>
  locale.startsWith('cs') ? 'cs' : locale.startsWith('sk') ? 'sk' : 'en';

export function selectionAnnouncement(
  selection: { label: string; x: number; y: number } | null,
  locale: string,
  unit: MeasurementUnit = 'mm',
  decimals = 2,
): string {
  const templates = ANNOUNCEMENT_TEMPLATES[announcementLocale(locale)];
  if (!selection) return templates.cleared;
  return fillTemplate(templates.selected, {
    label: selection.label,
    x: formatMeasurement(selection.x, unit, locale, decimals),
    y: formatMeasurement(selection.y, unit, locale, decimals),
  });
}

export function netAnnouncement(name: string, connections: number, locale: string): string {
  return fillTemplate(ANNOUNCEMENT_TEMPLATES[announcementLocale(locale)].net, {
    name,
    count: new Intl.NumberFormat(locale).format(connections),
  });
}

export function markerAnnouncement(
  markers: Array<{ severity: string; message: string }>,
  check: string,
  locale: string,
): string {
  const templates = ANNOUNCEMENT_TEMPLATES[announcementLocale(locale)];
  if (markers.length === 0) return fillTemplate(templates.clean, { check });
  const first = markers[0]!;
  return fillTemplate(templates.marker, { severity: first.severity, message: first.message });
}

/* ------------------------------------------------------------------ */
/* Keyboard-only selection operations                                  */
/* ------------------------------------------------------------------ */

export interface PlaceableItem {
  uuid: string;
  x: number;
  y: number;
  angle: number;
  mirror?: 'x' | 'y' | undefined;
}

/** Move one item by a grid step (arrow-key nudge); others untouched. */
export function nudgeItem<T extends PlaceableItem>(
  items: T[],
  uuid: string,
  dx: number,
  dy: number,
): T[] {
  return items.map((item) =>
    item.uuid === uuid ? { ...item, x: item.x + dx, y: item.y + dy } : item,
  );
}

export function rotateItem<T extends PlaceableItem>(items: T[], uuid: string, degrees = 90): T[] {
  return items.map((item) =>
    item.uuid === uuid ? { ...item, angle: (item.angle + degrees) % 360 } : item,
  );
}

export function mirrorItem<T extends PlaceableItem>(
  items: T[],
  uuid: string,
  axis: 'x' | 'y',
): T[] {
  return items.map((item) =>
    item.uuid === uuid ? { ...item, mirror: item.mirror === axis ? undefined : axis } : item,
  );
}

/**
 * Next selection when cycling with Tab / Shift+Tab through placed
 * items in reading order (top-to-bottom, left-to-right).
 */
export function cycleSelection<T extends PlaceableItem>(
  items: T[],
  currentUuid: string | null,
  direction: 1 | -1 = 1,
): string | null {
  if (items.length === 0) return null;
  const ordered = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
  const index = ordered.findIndex((item) => item.uuid === currentUuid);
  if (index === -1) return ordered[direction === 1 ? 0 : ordered.length - 1]?.uuid ?? '';
  return ordered[(index + direction + ordered.length) % ordered.length]?.uuid ?? '';
}

/**
 * Pin snap (settings-dead-b): nearest pin connection point within
 * `toleranceMm` of `point`, else null. Wired in KicadPanel.toSheet
 * behind `snapToPins` so wire/placement endpoints land exactly on
 * pins instead of only on the grid.
 */
export function nearestPinSnap(
  point: { x: number; y: number },
  pins: ReadonlyArray<{ x: number; y: number }>,
  toleranceMm: number,
): { x: number; y: number } | null {
  if (!(toleranceMm > 0)) return null;
  let best: { x: number; y: number } | null = null;
  let bestDistance = toleranceMm;
  for (const pin of pins) {
    const distance = Math.hypot(pin.x - point.x, pin.y - point.y);
    if (distance <= bestDistance) {
      best = pin;
      bestDistance = distance;
    }
  }
  return best ? { x: best.x, y: best.y } : null;
}

/** Reduced-motion preference resolved against the OS setting. */
export function resolvePcbReducedMotion(prefs: PcbPreferences, systemReduced: boolean): boolean {
  if (prefs.reducedMotion === 'reduce') return true;
  if (prefs.reducedMotion === 'full') return false;
  return systemReduced;
}

/** Minimum touch-target height (px) for panel tab buttons. */
export function pcbTouchTargetMinHeightPx(prefs: PcbPreferences): number {
  const scale = Math.min(2.5, Math.max(1, prefs.touchTargetScale || 1));
  return Math.round(28 * scale);
}

/* settings-dead-b2: symbol/footprint grid pitch wired. */

/** Grid line positions (mm) covering [min,max] at the editor pitch. */
export function pcbGridPositions(
  prefs: PcbPreferences,
  editor: 'symbol' | 'footprint',
  min: number,
  max: number,
): number[] {
  if (!prefs.showGrid) return [];
  const pitch = prefs.gridMm[editor] ?? 0;
  if (!(pitch > 0) || !(max > min)) return [];
  const out: number[] = [];
  for (let v = Math.ceil(min / pitch) * pitch; v <= max && out.length < 400; v += pitch) {
    out.push(Math.round(v * 1e6) / 1e6);
  }
  return out;
}
