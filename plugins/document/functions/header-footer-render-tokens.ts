import type { HeaderFooterConfig } from '@dockflow/lib/document-types';
import { displayedPageNumber } from './displayed-page-number';
import { formatPageNumber } from './format-page-number';
import type { HeaderFooterContext } from './header-footer';

export function renderTokens(
  text: string,
  config: HeaderFooterConfig,
  context: HeaderFooterContext,
): string {
  const date = context.date ?? new Date();
  const locale = context.locale ?? 'en-GB';
  const chapter =
    config.pageNumber.chapter && context.chapterNumber
      ? { number: context.chapterNumber, separator: config.pageNumber.chapterSeparator }
      : undefined;
  const values: Record<string, string> = {
    page: formatPageNumber(
      displayedPageNumber(config, context.page),
      config.pageNumber.format,
      chapter,
    ),
    pages: formatPageNumber(
      (config.pageNumber.startAt ?? 1) + (context.totalPages ?? context.page) - 1,
      config.pageNumber.format,
    ),
    title: context.title ?? '',
    author: context.author ?? '',
    chapter: context.chapterTitle ?? '',
    date: new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(date),
    time: new Intl.DateTimeFormat(locale, { timeStyle: 'short' }).format(date),
  };
  return text.replace(
    /\{(page|pages|title|author|chapter|date|time)\}/g,
    (_m, key: string) => values[key] ?? '',
  );
}
