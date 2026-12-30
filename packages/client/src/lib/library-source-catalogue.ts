import { CATALOGUE, type LibrarySourceDescriptor } from './music-library-sources';

export function librarySourceCatalogue(): LibrarySourceDescriptor[] {
  return CATALOGUE.map((entry) => ({ ...entry, requiredFields: [...entry.requiredFields] }));
}
