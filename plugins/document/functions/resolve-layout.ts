import type { PageSetup } from '@dockflow/lib/document-types';
import { CONTRACT_PAPER_CM, type ResolvedLayout } from './layout';
import { clamp } from './layout-clamp';
import { normalizeColumns } from './normalize-columns';
import { normalizeHyphenation } from './normalize-hyphenation';
import { normalizeLineNumbers } from './normalize-line-numbers';

export function resolveLayout(
  setup: Omit<PageSetup, 'paper'> & { paper?: string | undefined },
  paperCm: { widthCm: number; heightCm: number } = CONTRACT_PAPER_CM[
    (setup.paper as PageSetup['paper'] | undefined) ?? 'a4'
  ] ?? CONTRACT_PAPER_CM.a4,
  marginsCm: { leftCm: number; rightCm: number } = {
    leftCm: setup.marginCm,
    rightCm: setup.marginCm,
  },
): ResolvedLayout {
  const orientation = setup.orientation === 'landscape' ? 'landscape' : 'portrait';
  const custom = setup.customPaperCm
    ? {
        widthCm: clamp(setup.customPaperCm.widthCm, paperCm.widthCm, 5, 100),
        heightCm: clamp(setup.customPaperCm.heightCm, paperCm.heightCm, 5, 100),
      }
    : null;
  const base = custom ?? paperCm;
  const widthCm = orientation === 'landscape' ? base.heightCm : base.widthCm;
  const heightCm = orientation === 'landscape' ? base.widthCm : base.heightCm;
  const gutterCm = clamp(setup.gutterCm, 0, 0, 5);
  const gutterPosition = setup.gutterPosition === 'top' ? 'top' : 'left';
  const columns = normalizeColumns(setup.columns);
  const textWidth = Math.max(
    2,
    widthCm - marginsCm.leftCm - marginsCm.rightCm - (gutterPosition === 'left' ? gutterCm : 0),
  );
  const gaps = columns.spacingCm * (columns.count - 1);
  let columnWidthsCm: number[];
  if (columns.equalWidth || columns.widthsCm.length !== columns.count) {
    const each = Math.max(1, (textWidth - gaps) / columns.count);
    columnWidthsCm = Array.from({ length: columns.count }, () => Number(each.toFixed(2)));
  } else {
    const total = columns.widthsCm.reduce((sum, w) => sum + w, 0) || 1;
    columnWidthsCm = columns.widthsCm.map((w) =>
      Number(Math.max(1, ((textWidth - gaps) * w) / total).toFixed(2)),
    );
  }
  return {
    orientation,
    widthCm,
    heightCm,
    customPaper: custom !== null,
    gutterCm,
    gutterPosition,
    columns,
    columnWidthsCm,
    lineNumbers: normalizeLineNumbers(setup.lineNumbers),
    hyphenation: normalizeHyphenation(setup.hyphenation),
    verticalAlign: (['top', 'center', 'justified', 'bottom'] as const).includes(
      setup.verticalAlign as 'top',
    )
      ? (setup.verticalAlign as ResolvedLayout['verticalAlign'])
      : 'top',
    headerDistanceCm: clamp(setup.headerDistanceCm, 1.27, 0, 10),
    footerDistanceCm: clamp(setup.footerDistanceCm, 1.27, 0, 10),
  };
}
