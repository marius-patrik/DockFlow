import {
  BROWSE_KINDS,
  DEFAULT_VIEW_SETTINGS,
  NAV_TABS,
  STATUS_ITEMS,
  type StatusItem,
  VIEW_MODES,
  type ViewSettings,
  ZOOM_FIT_MODES,
} from './view';

const clamp = (v: unknown, min: number, max: number, fallback: number) => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.min(max, Math.max(min, n));
};

const pick = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;

const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);

/** Junk-tolerant normalisation of persisted / supplied view settings. */
export function normalizeViewSettings(input: unknown): ViewSettings {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const grid = (raw.grid && typeof raw.grid === 'object' ? raw.grid : {}) as Record<
    string,
    unknown
  >;
  const imm = (raw.immersive && typeof raw.immersive === 'object' ? raw.immersive : {}) as Record<
    string,
    unknown
  >;
  const d = DEFAULT_VIEW_SETTINGS;
  const statusItems = Array.isArray(raw.statusItems)
    ? [
        ...new Set(
          raw.statusItems.filter((i): i is StatusItem =>
            (STATUS_ITEMS as readonly string[]).includes(String(i)),
          ),
        ),
      ]
    : d.statusItems;
  return {
    mode: pick(raw.mode, VIEW_MODES, d.mode),
    pageDark: bool(raw.pageDark, d.pageDark),
    rulers: bool(raw.rulers, d.rulers),
    verticalRuler: bool(raw.verticalRuler, d.verticalRuler),
    gridlines: bool(raw.gridlines, d.gridlines),
    grid: {
      spacingCm: clamp(grid.spacingCm, 0.1, 5, d.grid.spacingCm),
      originXCm: clamp(grid.originXCm, -10, 10, 0),
      originYCm: clamp(grid.originYCm, -10, 10, 0),
      snap: bool(grid.snap, false),
    },
    navigationPane: bool(raw.navigationPane, d.navigationPane),
    navTab: pick(raw.navTab, NAV_TABS, d.navTab),
    navHeadingLevels: Math.round(clamp(raw.navHeadingLevels, 1, 9, d.navHeadingLevels)),
    zoomFit: pick(raw.zoomFit, ZOOM_FIT_MODES, d.zoomFit),
    manyPages: Math.round(clamp(raw.manyPages, 2, 16, d.manyPages)),
    split: bool(raw.split, d.split),
    syncScroll: bool(raw.syncScroll, d.syncScroll),
    readColumns: raw.readColumns === 1 ? 1 : 2,
    readTextSize: Math.round(clamp(raw.readTextSize, 50, 300, d.readTextSize)),
    editInReadMode: bool(raw.editInReadMode, d.editInReadMode),
    outlineShowFormatting: bool(raw.outlineShowFormatting, d.outlineShowFormatting),
    outlineFirstLineOnly: bool(raw.outlineFirstLineOnly, d.outlineFirstLineOnly),
    outlineShowLevels: Math.round(clamp(raw.outlineShowLevels, 1, 9, d.outlineShowLevels)),
    draftFont: bool(raw.draftFont, d.draftFont),
    styleAreaCm: clamp(raw.styleAreaCm, 0, 10, d.styleAreaCm),
    immersive: {
      columnWidth: pick(imm.columnWidth, ['narrow', 'moderate', 'wide'] as const, 'moderate'),
      pageColour: pick(
        imm.pageColour,
        ['default', 'sepia', 'dark', 'contrast'] as const,
        'default',
      ),
      lineFocus: ([0, 1, 3, 5].includes(Number(imm.lineFocus)) ? Number(imm.lineFocus) : 0) as
        | 0
        | 1
        | 3
        | 5,
      textSpacing: pick(imm.textSpacing, ['normal', 'loose', 'very-loose'] as const, 'normal'),
      syllables: bool(imm.syllables, false),
      partsOfSpeech: bool(imm.partsOfSpeech, false),
      pictureDictionary: bool(imm.pictureDictionary, false),
      readAloud: bool(imm.readAloud, false),
    },
    statusItems,
    browseKind: pick(raw.browseKind, BROWSE_KINDS, d.browseKind),
  };
}
