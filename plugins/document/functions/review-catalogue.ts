import {
  DEFAULT_MARKUP_FILTER,
  DEFAULT_PROOFING_OPTIONS,
  MARKUP_MODES,
  PROTECT_MODES,
  THESAURUS_WORDS,
} from './review';

export function reviewCatalogue() {
  return {
    markupModes: MARKUP_MODES,
    protectModes: PROTECT_MODES,
    thesaurusWords: THESAURUS_WORDS,
    defaultProofingOptions: DEFAULT_PROOFING_OPTIONS,
    defaultMarkupFilter: DEFAULT_MARKUP_FILTER,
  };
}
