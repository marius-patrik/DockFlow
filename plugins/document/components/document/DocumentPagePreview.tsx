import { withContentKeys } from '@dockflow/lib/with-content-keys';
import { useTranslation } from 'react-i18next';
import type { PageSetup } from '../../functions/document';

/** Paper dimensions in cm, portrait. */
const PAPER_CM: Record<PageSetup['paper'], { width: number; height: number }> = {
  a4: { width: 21, height: 29.7 },
  'us-letter': { width: 21.6, height: 27.9 },
  a5: { width: 14.8, height: 21 },
  a3: { width: 29.7, height: 42 },
};

/**
 * Page-setup preview: the chosen paper at true aspect ratio with the
 * margin box, header/footer and page-number placement, updating as
 * the sidebar controls change. Form follows function — the preview is
 * the setup, drawn.
 */
export function DocumentPagePreview({ pageSetup }: { pageSetup: PageSetup }) {
  const { t } = useTranslation();
  const base = pageSetup.customPaperCm
    ? { width: pageSetup.customPaperCm.widthCm, height: pageSetup.customPaperCm.heightCm }
    : (PAPER_CM[pageSetup.paper] ?? PAPER_CM.a4);
  const paper =
    pageSetup.orientation === 'landscape'
      ? { width: Math.max(base.width, base.height), height: Math.min(base.width, base.height) }
      : base;
  const marginX = Math.min(45, (pageSetup.marginCm / paper.width) * 100);
  const marginY = Math.min(45, (pageSetup.marginCm / paper.height) * 100);
  return (
    <figure className="grid gap-1">
      <div
        role="img"
        aria-label={t('document.pagePreview', {
          paper: pageSetup.paper.toUpperCase(),
          margin: pageSetup.marginCm,
          defaultValue: '{{paper}} page preview, {{margin}} cm margins',
        })}
        className="relative mx-auto w-full max-w-40 overflow-hidden rounded-sm border border-black/10 bg-white text-black shadow-sm"
        style={{ aspectRatio: `${paper.width} / ${paper.height}` }}
      >
        <div
          className="absolute border border-dashed border-black/25"
          style={{
            left: `${marginX}%`,
            right: `${marginX}%`,
            top: `${marginY}%`,
            bottom: `${marginY}%`,
          }}
        >
          <div className="grid gap-1 p-1" aria-hidden="true">
            {withContentKeys([92, 100, 84, 100, 64], (width) => String(width)).map(
              ({ key, item: width }) => (
                <span
                  key={key}
                  className="block h-1 rounded-full bg-black/20"
                  style={{ width: `${width}%` }}
                />
              ),
            )}
          </div>
        </div>
        {pageSetup.header ? (
          <span className="absolute inset-x-0 top-1 truncate px-2 text-center text-micro text-black/50">
            {pageSetup.header}
          </span>
        ) : null}
        {pageSetup.footer ? (
          <span className="absolute inset-x-0 bottom-1 truncate px-2 text-center text-micro text-black/50">
            {pageSetup.footer}
          </span>
        ) : null}
        {pageSetup.pageNumbers ? (
          <span className="absolute end-2 bottom-1 text-micro text-black/50">1</span>
        ) : null}
      </div>
      <figcaption className="text-center text-caption opacity-60">
        {pageSetup.paper.toUpperCase()} · {pageSetup.marginCm} cm · {pageSetup.fontFamily}{' '}
        {pageSetup.fontSizePt}pt
      </figcaption>
    </figure>
  );
}
