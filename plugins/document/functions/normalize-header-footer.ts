import type {
  HeaderFooterConfig,
  HeaderFooterVariant,
  PageNumberFormat,
  PageNumberSettings,
} from '@dockflow/lib/document-types';
import {
  ALIGNMENTS,
  DEFAULT_PAGE_NUMBER,
  EMPTY_ZONES,
  FORMATS,
  POSITIONS,
  SEPARATORS,
} from './header-footer';
import { normalizeZones } from './header-footer-normalize-zones';
import { zoneText } from './header-footer-zone-text';

function normalizeVariant(value: unknown): HeaderFooterVariant {
  const raw = value && typeof value === 'object' ? (value as Partial<HeaderFooterVariant>) : {};
  return { header: normalizeZones(raw.header), footer: normalizeZones(raw.footer) };
}

function normalizePageNumber(value: unknown, legacyEnabled: boolean): PageNumberSettings {
  const raw = value && typeof value === 'object' ? (value as Partial<PageNumberSettings>) : {};
  const startAt =
    typeof raw.startAt === 'number' && Number.isFinite(raw.startAt)
      ? Math.min(9999, Math.max(1, Math.round(raw.startAt)))
      : null;
  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : legacyEnabled,
    position: POSITIONS.includes(raw.position as never)
      ? (raw.position as PageNumberSettings['position'])
      : DEFAULT_PAGE_NUMBER.position,
    alignment: ALIGNMENTS.includes(raw.alignment as never)
      ? (raw.alignment as PageNumberSettings['alignment'])
      : DEFAULT_PAGE_NUMBER.alignment,
    format: FORMATS.includes(raw.format as never)
      ? (raw.format as PageNumberFormat)
      : DEFAULT_PAGE_NUMBER.format,
    startAt,
    chapter: raw.chapter === true,
    chapterSeparator: SEPARATORS.includes(raw.chapterSeparator as never)
      ? (raw.chapterSeparator as PageNumberSettings['chapterSeparator'])
      : DEFAULT_PAGE_NUMBER.chapterSeparator,
  };
}

/**
 * Normalise a persisted/submitted config, deriving zones from the
 * legacy centre strings when no config was ever stored.
 */
export function normalizeHeaderFooter(
  value: unknown,
  legacy?: { header: string; footer: string; pageNumbers: boolean },
): HeaderFooterConfig {
  const raw = value && typeof value === 'object' ? (value as Partial<HeaderFooterConfig>) : null;
  if (!raw) {
    return {
      header: { ...EMPTY_ZONES, center: zoneText(legacy?.header) },
      footer: { ...EMPTY_ZONES, center: zoneText(legacy?.footer) },
      differentFirstPage: false,
      firstPage: normalizeVariant(null),
      differentOddEven: false,
      evenPage: normalizeVariant(null),
      linkToPrevious: true,
      pageNumber: normalizePageNumber(null, legacy?.pageNumbers !== false),
    };
  }
  return {
    header: normalizeZones(raw.header),
    footer: normalizeZones(raw.footer),
    differentFirstPage: raw.differentFirstPage === true,
    firstPage: normalizeVariant(raw.firstPage),
    differentOddEven: raw.differentOddEven === true,
    evenPage: normalizeVariant(raw.evenPage),
    linkToPrevious: raw.linkToPrevious !== false,
    pageNumber: normalizePageNumber(raw.pageNumber, legacy?.pageNumbers !== false),
  };
}
