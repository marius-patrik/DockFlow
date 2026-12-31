import type { SectionStartType } from '@dockflow/lib/document-types';
import { SECTION_START_TYPES } from './sections';
import { oneOf } from './sections-one-of';

export function normalizeStartType(value: unknown): SectionStartType {
  return oneOf(value, SECTION_START_TYPES) ?? 'next-page';
}
