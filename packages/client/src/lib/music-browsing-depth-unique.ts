import { foldLibraryText } from './fold-library-text';

export function unique(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))].sort((a, b) =>
    foldLibraryText(a).localeCompare(foldLibraryText(b)),
  );
}
