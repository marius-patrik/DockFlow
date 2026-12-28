import type { ReactNode } from 'react';
import { ShowMoreRows } from './show-more-rows';
import { useChunkedCount } from './use-chunked-count';

/**
 * Chunked mounting for a variable-height entry list (UX §10, e.g. a
 * folder with thousands of files): first chunk mounts immediately,
 * "show more" appends below the viewport so the scroll anchor and
 * keyboard focus never move. Small lists render whole, unchanged.
 */
export function ChunkedEntryList<T>({
  items,
  resetKey,
  renderItem,
}: {
  items: readonly T[];
  resetKey: string;
  renderItem: (item: T) => ReactNode;
}) {
  const { count, showMore } = useChunkedCount(items.length, resetKey);
  return (
    <>
      {items.slice(0, count).map(renderItem)}
      <ShowMoreRows shown={count} total={items.length} onShowMore={showMore} />
    </>
  );
}
