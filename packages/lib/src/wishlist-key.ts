import { foldCatalogueText } from '@dockflow/lib/fold-catalogue-text';

export function wishlistKey(entry: {
  title: string;
  artist: string;
  isrc?: string | null;
}): string {
  if (entry.isrc?.trim()) return `isrc:${entry.isrc.trim().toUpperCase()}`;
  return `${foldCatalogueText(entry.artist.split(/[,&]/)[0] ?? '')}|${foldCatalogueText(entry.title)}`;
}
