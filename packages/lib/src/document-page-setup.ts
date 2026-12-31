/**
 * Document page setup: paper sizes, per-side margins and the
 * contract-shaped wire conversion. Shared contract types live in
 * `@dockflow/lib/document-types`; this is the panel-shaped setup
 * (`DocumentPageSetup`) persisted in document state, extracted to
 * `@dockflow/lib` so `@dockflow/plugin-document` functions consume
 * it without importing the client shell. `lib/document` re-exports
 * it for existing client consumers.
 */
import { DEFAULT_PAGE_SETUP, type PageSetup } from './document-types';

/**
 * Paper sizes. Ids are Typst `page(paper: …)` names verbatim, so the
 * Typst preamble emits the id unchanged; dimensions drive the editor
 * page shape and the page-setup dialog. The shared contract type
 * (`PageSetup` in document-types) still enumerates only the original
 * four sizes, so the panel works with `DocumentPageSetup` and converts
 * at the wire boundary (`wirePageSetup`) until the contract widens.
 */
export type PaperSizeId =
  'us-letter' | 'a4' | 'a3' | 'a5' | 'us-legal' | 'us-tabloid' | 'us-executive';

export const PAPER_SIZES: Record<
  PaperSizeId,
  { label: string; widthCm: number; heightCm: number }
> = {
  'us-letter': { label: 'Letter', widthCm: 21.59, heightCm: 27.94 },
  a4: { label: 'A4', widthCm: 21, heightCm: 29.7 },
  a3: { label: 'A3', widthCm: 29.7, heightCm: 42 },
  a5: { label: 'A5', widthCm: 14.8, heightCm: 21 },
  'us-legal': { label: 'Legal', widthCm: 21.59, heightCm: 35.56 },
  'us-tabloid': { label: 'Tabloid', widthCm: 27.94, heightCm: 43.18 },
  'us-executive': { label: 'Executive', widthCm: 18.41, heightCm: 26.67 },
};

export interface PageMargins {
  topCm: number;
  bottomCm: number;
  /** Inside margin when `mirroredMargins` is on, left margin otherwise. */
  leftCm: number;
  /** Outside margin when `mirroredMargins` is on, right margin otherwise. */
  rightCm: number;
}

/** Word's margin presets (values converted from inches). */
export type MarginPresetId = 'normal' | 'narrow' | 'moderate' | 'wide' | 'mirrored' | 'office';

export const MARGIN_PRESETS: Record<
  MarginPresetId,
  { label: string; margins: PageMargins; mirrored: boolean }
> = {
  normal: {
    label: 'Normal',
    margins: { topCm: 2.54, bottomCm: 2.54, leftCm: 2.54, rightCm: 2.54 },
    mirrored: false,
  },
  narrow: {
    label: 'Narrow',
    margins: { topCm: 1.27, bottomCm: 1.27, leftCm: 1.27, rightCm: 1.27 },
    mirrored: false,
  },
  moderate: {
    label: 'Moderate',
    margins: { topCm: 2.54, bottomCm: 2.54, leftCm: 1.91, rightCm: 1.91 },
    mirrored: false,
  },
  wide: {
    label: 'Wide',
    margins: { topCm: 2.54, bottomCm: 2.54, leftCm: 5.08, rightCm: 5.08 },
    mirrored: false,
  },
  mirrored: {
    label: 'Mirrored',
    margins: { topCm: 2.54, bottomCm: 2.54, leftCm: 3.18, rightCm: 2.54 },
    mirrored: true,
  },
  office: {
    label: 'Office 2003 default',
    margins: { topCm: 2.54, bottomCm: 2.54, leftCm: 3.18, rightCm: 3.18 },
    mirrored: false,
  },
};

/**
 * Page setup as the panel holds it: the shared contract plus the full
 * paper-size set and per-side margins. `marginCm` stays the uniform
 * fallback (editor page padding, sidebar slider) and is kept in sync
 * as the mean of `margins`; editing it directly resets `margins` to
 * uniform (see DocumentPanel's page-setup handler).
 */
export interface DocumentPageSetup extends Omit<PageSetup, 'paper'> {
  paper: PaperSizeId;
  margins?: PageMargins;
  /** Left/right margins are inside/outside (binding) margins. */
  mirroredMargins?: boolean;
}

export const DEFAULT_DOCUMENT_PAGE_SETUP: DocumentPageSetup = {
  ...DEFAULT_PAGE_SETUP,
  margins: { topCm: 2.5, bottomCm: 2.5, leftCm: 2.5, rightCm: 2.5 },
  mirroredMargins: false,
};

/** Effective per-side margins, deriving uniform margins for old saves. */
export function pageMargins(setup: DocumentPageSetup): PageMargins {
  return (
    setup.margins ?? {
      topCm: setup.marginCm,
      bottomCm: setup.marginCm,
      leftCm: setup.marginCm,
      rightCm: setup.marginCm,
    }
  );
}

/** Page setup with per-side margins applied (uniform fallback resynced). */
export function withPageMargins(
  setup: DocumentPageSetup,
  margins: PageMargins,
  mirrored: boolean,
): DocumentPageSetup {
  const marginCm = (margins.topCm + margins.bottomCm + margins.leftCm + margins.rightCm) / 4;
  return { ...setup, margins, mirroredMargins: mirrored, marginCm };
}

export function applyMarginPreset(
  setup: DocumentPageSetup,
  preset: MarginPresetId,
): DocumentPageSetup {
  const entry = MARGIN_PRESETS[preset];
  return withPageMargins(setup, { ...entry.margins }, entry.mirrored);
}

/** The preset the current margins match exactly, or 'custom'. */
export function marginPresetFor(setup: DocumentPageSetup): MarginPresetId | 'custom' {
  const margins = pageMargins(setup);
  const mirrored = setup.mirroredMargins ?? false;
  for (const [id, preset] of Object.entries(MARGIN_PRESETS) as Array<
    [MarginPresetId, (typeof MARGIN_PRESETS)[MarginPresetId]]
  >) {
    if (preset.mirrored !== mirrored) continue;
    const target = preset.margins;
    if (
      Math.abs(target.topCm - margins.topCm) < 0.005 &&
      Math.abs(target.bottomCm - margins.bottomCm) < 0.005 &&
      Math.abs(target.leftCm - margins.leftCm) < 0.005 &&
      Math.abs(target.rightCm - margins.rightCm) < 0.005
    ) {
      return id;
    }
  }
  return 'custom';
}

/**
 * Contract-shaped page setup for server calls: paper sizes outside the
 * contract enum fall back to A4 and per-side margins are dropped. The
 * full setup is restored into the generated Typst preamble by
 * `applyPageSetupToTypstSource`, and persisted in the local mirror.
 */
export function wirePageSetup(setup: DocumentPageSetup): PageSetup {
  const paper: PageSetup['paper'] =
    setup.paper === 'a4' ||
    setup.paper === 'us-letter' ||
    setup.paper === 'a5' ||
    setup.paper === 'a3'
      ? setup.paper
      : 'a4';
  return {
    paper,
    marginCm: setup.marginCm,
    fontFamily: setup.fontFamily,
    fontSizePt: setup.fontSizePt,
    header: setup.header,
    footer: setup.footer,
    pageNumbers: setup.pageNumbers,
    headerFooter: setup.headerFooter,
    design: setup.design
      ? {
          ...setup.design,
          pageBorder: {
            ...setup.design.pageBorder,
            art: (['stars', 'diamonds', 'leaves', 'hearts', 'waves', 'checks'] as const).includes(
              setup.design.pageBorder.art as 'stars',
            )
              ? (setup.design.pageBorder.art as 'stars')
              : ('stars' as const),
          },
        }
      : setup.design,
  };
}
