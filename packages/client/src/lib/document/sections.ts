import type {
  HeaderFooterConfig,
  PageSetup,
  SectionProperties,
  SectionStartType,
} from '@/lib/document-types';

export const SECTION_START_TYPES: SectionStartType[] = [
  'next-page',
  'continuous',
  'even-page',
  'odd-page',
];

export const PAPERS = ['a4', 'us-letter', 'a5', 'a3'] as const;

export interface DocumentSection {
  index: number;
  /** How this section starts; section 0 always 'next-page' (document start). */
  startType: SectionStartType;
  /** Top-level block range [fromBlock, toBlock) this section covers. */
  fromBlock: number;
  toBlock: number;
  /** Index of the break node ending this section, null for the final one. */
  breakBlock: number | null;
  properties: SectionProperties;
  /** Base setup with this section's overrides applied. */
  effectiveSetup: PageSetup;
  /** Header/footer after Link-to-Previous resolution. */
  effectiveHeaderFooter: HeaderFooterConfig;
  /** This section's own config (page numbering never inherits via link). */
  ownHeaderFooter: HeaderFooterConfig;
  linkedToPrevious: boolean;
}

export interface SectionNumbering {
  index: number;
  /** Physical pages consumed, including any parity filler page. */
  fillerPages: number;
  firstDisplayed: number;
  lastDisplayed: number;
  format: HeaderFooterConfig['pageNumber']['format'];
  restarted: boolean;
}

export const TWIPS_PER_CM = 567;

export const DOCX_TYPE: Record<SectionStartType, string> = {
  'next-page': 'nextPage',
  continuous: 'continuous',
  'even-page': 'evenPage',
  'odd-page': 'oddPage',
};

export const DOCX_FORMAT: Record<string, string> = {
  decimal: 'decimal',
  'roman-lower': 'lowerRoman',
  'roman-upper': 'upperRoman',
  'letter-lower': 'lowerLetter',
  'letter-upper': 'upperLetter',
};

export type SubdocumentOp =
  | { kind: 'insert'; path: string; title?: string; at?: number }
  | { kind: 'expand' | 'collapse' | 'lock' | 'unlock' | 'remove'; id: string }
  | { kind: 'merge'; ids: string[] }
  | { kind: 'split'; id: string; paths: string[] }
  | { kind: 'relink'; id: string; path: string };

export const SECTION_CATALOGUE = SECTION_START_TYPES.map((startType) => ({
  startType,
  label:
    startType === 'next-page'
      ? 'Next Page'
      : startType === 'continuous'
        ? 'Continuous'
        : startType === 'even-page'
          ? 'Even Page'
          : 'Odd Page',
}));
