import type {
  HeaderFooterConfig,
  HeaderFooterVariant,
  HeaderFooterZones,
} from '@dockflow/lib/document-types';
import { displayedPageNumber } from './displayed-page-number';
import { formatPageNumber } from './format-page-number';
import type { HeaderFooterContext, ResolvedHeaderFooter } from './header-footer';
import { renderTokens } from './header-footer-render-tokens';

function renderZones(
  zones: HeaderFooterZones,
  config: HeaderFooterConfig,
  context: HeaderFooterContext,
): HeaderFooterZones {
  return {
    left: renderTokens(zones.left, config, context),
    center: renderTokens(zones.center, config, context),
    right: renderTokens(zones.right, config, context),
  };
}

export function resolveHeaderFooter(
  config: HeaderFooterConfig,
  context: HeaderFooterContext,
): ResolvedHeaderFooter {
  const variant: ResolvedHeaderFooter['variant'] =
    context.page === 1 && config.differentFirstPage
      ? 'first'
      : context.page % 2 === 0 && config.differentOddEven
        ? 'even'
        : 'primary';
  const source: HeaderFooterVariant =
    variant === 'first'
      ? config.firstPage
      : variant === 'even'
        ? config.evenPage
        : { header: config.header, footer: config.footer };
  const header = renderZones(source.header, config, context);
  const footer = renderZones(source.footer, config, context);
  const settings = config.pageNumber;
  let marginPageNumber = '';
  let marginSide: ResolvedHeaderFooter['marginSide'] = null;
  if (settings.enabled) {
    const chapter =
      settings.chapter && context.chapterNumber
        ? { number: context.chapterNumber, separator: settings.chapterSeparator }
        : undefined;
    const number = formatPageNumber(
      displayedPageNumber(config, context.page),
      settings.format,
      chapter,
    );
    if (
      variant === 'primary' &&
      (settings.position === 'margin-left' || settings.position === 'margin-right')
    ) {
      marginPageNumber = number;
      marginSide = settings.position === 'margin-left' ? 'left' : 'right';
    } else if (variant === 'primary') {
      // Word: the automatic number lives in the primary header/footer;
      // first/even variants carry it only via an explicit {page} token.
      const zones = settings.position === 'top' ? header : footer;
      const existing = zones[settings.alignment];
      // A {page} token already in the zone is the number; don't double it.
      const raw = (settings.position === 'top' ? source.header : source.footer)[settings.alignment];
      if (!raw.includes('{page}')) {
        zones[settings.alignment] = existing ? `${existing} · ${number}` : number;
      }
    }
  }
  return { variant, header, footer, marginPageNumber, marginSide };
}
