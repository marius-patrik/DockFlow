export const PRESET_CONTENT_TYPES = [
  'brushes',
  'swatches',
  'gradients',
  'patterns',
  'styles',
  'shapes',
  'tools',
  'actions',
  'workspaces',
  'contours',
  'colour-lookup',
  'camera-raw',
  'skies',
  'artboards',
  'new-documents',
] as const;
export type PresetContentType = (typeof PRESET_CONTENT_TYPES)[number];

export interface PresetContentItem {
  id: string;
  type: PresetContentType;
  name: string;
  group: string;
  tags: string[];
  data: Record<string, unknown>;
}

export interface PresetSet {
  id: string;
  type: PresetContentType;
  name: string;
  description: string;
  items: PresetContentItem[];
}

export const slug = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

export function item(
  type: PresetContentType,
  group: string,
  name: string,
  tags: string[],
  data: Record<string, unknown>,
): PresetContentItem {
  return { id: `${type}:${slug(group)}:${slug(name)}`, type, name, group, tags, data };
}

export function set(
  type: PresetContentType,
  name: string,
  description: string,
  items: PresetContentItem[],
): PresetSet {
  return { id: `${type}:${slug(name)}`, type, name, description, items };
}

export const brush = (
  group: string,
  name: string,
  tags: string[],
  size: number,
  hardness: number,
  extra: Record<string, unknown> = {},
) =>
  item('brushes', group, name, tags, {
    size,
    hardness,
    spacing: 10,
    flow: 100,
    opacity: 100,
    angle: 0,
    roundness: 100,
    texture: 'none',
    scatter: 0,
    ...extra,
  });

export const swatches = (group: string, entries: [string, string][]) =>
  entries.map(([name, hex]) => item('swatches', group, name, ['colour'], { hex }));

export const gradient = (
  group: string,
  name: string,
  tags: string[],
  stops: [number, string, number?][],
) =>
  item('gradients', group, name, tags, {
    kind: 'linear',
    stops: stops.map(([offset, color, opacity]) => ({ offset, color, opacity: opacity ?? 100 })),
  });
