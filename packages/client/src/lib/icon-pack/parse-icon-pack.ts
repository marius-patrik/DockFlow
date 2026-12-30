import { parseVsCodeIconTheme } from '@dockflow/plugin-code/functions/vscode-format/parse-vscode-icon-theme';
import { sanitizeSvg } from '@/lib/sanitize-svg';
import type { IconPackFile, IconPackIcon, ParsedIconPack } from './icon-pack-types';
import { parseIconMappings } from './parse-icon-mappings';
import { slugifyIconId } from './slugify-icon-id';

const MAX_ICONS = 512;

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function normalisePath(path: string): string {
  return path.replace(/\\/g, '/').replace(/^\.\//, '').toLowerCase();
}

function baseName(path: string): string {
  return normalisePath(path).split('/').pop() ?? '';
}

function collectIcons(
  entries: { id: string; name: string; svg: string }[],
  skipped: string[],
): IconPackIcon[] {
  const byId = new Map<string, IconPackIcon>();
  for (const entry of entries) {
    const id = slugifyIconId(entry.id);
    if (!id || !entry.svg.includes('<svg')) {
      skipped.push(`${entry.id || '(unnamed)'}: not an SVG icon`);
      continue;
    }
    byId.set(id, { id, name: entry.name || id, svg: sanitizeSvg(entry.svg) });
  }
  const icons = [...byId.values()];
  if (icons.length > MAX_ICONS) {
    skipped.push(`${icons.length - MAX_ICONS} icons over the ${MAX_ICONS} pack limit`);
    return icons.slice(0, MAX_ICONS);
  }
  return icons;
}

function parseNativePack(doc: Record<string, unknown>, fileName: string): ParsedIconPack {
  const skipped: string[] = [];
  const rawIcons = Array.isArray(doc.icons) ? doc.icons : [];
  const icons = collectIcons(
    rawIcons.flatMap((entry) => {
      const record = asRecord(entry);
      if (!record || typeof record.svg !== 'string') return [];
      return [
        {
          id: typeof record.id === 'string' ? record.id : '',
          name: typeof record.name === 'string' ? record.name : '',
          svg: record.svg,
        },
      ];
    }),
    skipped,
  );
  return {
    label:
      typeof doc.label === 'string' && doc.label.trim()
        ? doc.label.trim()
        : baseName(fileName).replace(/\.json$/, ''),
    source: 'dockflow',
    icons,
    panelMappings: parseIconMappings(doc.panelMappings),
    fileMappings: parseIconMappings(doc.fileMappings),
    skipped,
  };
}

/**
 * Parse an icon pack from the files the user selected: one JSON document
 * (Dockflow native pack, VS Code file icon theme, or VS Code product
 * icon theme) plus, for VS Code themes, the SVG files it references.
 * VS Code themes parse through the lossless document core
 * (`@/lib/vscode-format/parse-vscode-icon-theme`). Returns null when no
 * selected JSON is a recognisable pack.
 */
export function parseIconPack(files: IconPackFile[]): ParsedIconPack | null {
  for (const file of files) {
    if (!/\.json$/i.test(file.name)) continue;
    let doc: Record<string, unknown> | null;
    try {
      doc = asRecord(JSON.parse(file.text));
    } catch {
      continue;
    }
    if (!doc) continue;
    if (doc.format === 'dockflow-icon-pack') return parseNativePack(doc, file.name);
    if (asRecord(doc.iconDefinitions)) {
      const theme = parseVsCodeIconTheme(doc, file.name, files);
      return {
        label: theme.label,
        source: theme.kind === 'file' ? 'vscode-file' : 'vscode-product',
        icons: theme.icons,
        panelMappings: theme.panelMappings,
        fileMappings: theme.fileMappings,
        skipped: theme.skipped,
        document: theme.document,
        missingAssets: theme.missingAssets,
        preserved: theme.preserved,
      };
    }
  }
  return null;
}
