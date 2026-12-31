import { classifyLibraryView } from './classify-library-view';
import { resolutionBucket } from './resolution-bucket';
import type { LibraryView, LibraryViewItem, ResolutionBucket } from './video-metadata';

export function libraryFacets(items: LibraryViewItem[]): {
  views: Record<LibraryView, number>;
  genres: string[];
  years: number[];
  resolutions: Record<ResolutionBucket, number>;
} {
  const views: Record<LibraryView, number> = {
    movies: 0,
    shows: 0,
    'music-videos': 0,
    other: 0,
  };
  const resolutions: Record<ResolutionBucket, number> = {
    sd: 0,
    hd: 0,
    'full-hd': 0,
    uhd: 0,
    unknown: 0,
  };
  const genres = new Set<string>();
  const years = new Set<number>();
  for (const item of items) {
    views[classifyLibraryView(item)] += 1;
    resolutions[resolutionBucket(item.height)] += 1;
    if (item.tags.genre) genres.add(item.tags.genre);
    if (item.year) years.add(item.year);
  }
  return {
    views,
    genres: [...genres].sort(),
    years: [...years].sort((a, b) => b - a),
    resolutions,
  };
}
