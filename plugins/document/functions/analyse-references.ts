import type { TiptapNode } from '@dockflow/lib/document-types';
import { buildAuthorities } from './build-authorities';
import { buildIndex } from './build-index';
import { collectAuthorityMarks } from './collect-authority-marks';
import { collectCaptions } from './collect-captions';
import { collectIndexMarks } from './collect-index-marks';
import { collectNotes } from './collect-notes';
import { collectSources } from './collect-sources';
import {
  DEFAULT_NOTE_OPTIONS,
  DEFAULT_TOC_OPTIONS,
  type NoteOptions,
  type ReferencesAnalysis,
  type TocOptions,
} from './references';
import { tocEntries } from './toc-entries';

export function analyseReferences(
  doc: TiptapNode,
  tocOptions: TocOptions = DEFAULT_TOC_OPTIONS,
  noteOptions: NoteOptions = DEFAULT_NOTE_OPTIONS,
): ReferencesAnalysis {
  return {
    toc: tocEntries(doc, tocOptions),
    notes: collectNotes(doc, noteOptions),
    captions: collectCaptions(doc),
    sources: collectSources(doc),
    index: buildIndex(collectIndexMarks(doc)),
    authorities: buildAuthorities(collectAuthorityMarks(doc)),
  };
}
