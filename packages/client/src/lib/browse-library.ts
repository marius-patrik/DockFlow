import { classifyLibraryView } from './classify-library-view';
import { resolutionBucket } from './resolution-bucket';
import type { LibraryBrowseFilter, LibrarySort, LibraryViewItem } from './video-metadata';

export function browseLibrary(
  items: LibraryViewItem[],
  filter: LibraryBrowseFilter = {},
  sort: LibrarySort = 'title',
): LibraryViewItem[] {
  const search = filter.search?.trim().toLowerCase();
  const rows = items.filter((item) => {
    if (filter.view && filter.view !== 'all' && classifyLibraryView(item) !== filter.view)
      return false;
    if (filter.genre && (item.tags.genre ?? '').toLowerCase() !== filter.genre.toLowerCase())
      return false;
    if (filter.yearFrom !== undefined && (item.year === null || item.year < filter.yearFrom))
      return false;
    if (filter.yearTo !== undefined && (item.year === null || item.year > filter.yearTo))
      return false;
    if (filter.minRating !== undefined && item.rating < filter.minRating) return false;
    if (filter.watched === 'watched' && !item.watched) return false;
    if (filter.watched === 'unwatched' && item.watched) return false;
    if (
      filter.resolution &&
      filter.resolution !== 'all' &&
      resolutionBucket(item.height) !== filter.resolution
    )
      return false;
    if (search && !`${item.title} ${item.path}`.toLowerCase().includes(search)) return false;
    return true;
  });
  const byTitle = (a: LibraryViewItem, b: LibraryViewItem) => a.title.localeCompare(b.title);
  switch (sort) {
    case 'year':
      rows.sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || byTitle(a, b));
      break;
    case 'rating':
      rows.sort((a, b) => b.rating - a.rating || byTitle(a, b));
      break;
    case 'duration':
      rows.sort((a, b) => (b.durationSec ?? 0) - (a.durationSec ?? 0) || byTitle(a, b));
      break;
    case 'size':
      rows.sort((a, b) => (b.sizeBytes ?? 0) - (a.sizeBytes ?? 0) || byTitle(a, b));
      break;
    default:
      rows.sort(byTitle);
  }
  return rows;
}
