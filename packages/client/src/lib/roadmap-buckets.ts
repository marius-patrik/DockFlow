import type { ProjectColumn, ProjectField, ProjectItem } from '@dockflow/lib/github-projects';
import { fieldValueOf } from './field-value-of';

/**
 * Roadmap buckets: by iteration title when an iteration field is given,
 * else by month (`YYYY-MM`) of a date field. Undated items land last.
 */
export function roadmapBuckets(items: ProjectItem[], field: ProjectField | null): ProjectColumn[] {
  if (!field) return [{ key: 'all', label: 'Items', color: 'GRAY', items: [...items] }];
  const buckets = new Map<string, ProjectColumn>();
  const undated: ProjectItem[] = [];
  const bucketFor = (key: string, label: string) => {
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { key, label, color: 'GRAY', items: [] };
      buckets.set(key, bucket);
    }
    return bucket;
  };
  for (const item of items) {
    const value = fieldValueOf(item, field.id);
    if (field.dataType === 'ITERATION' && value?.iterationId) {
      const iteration = field.iterations.find((entry) => entry.id === value.iterationId);
      bucketFor(value.iterationId, iteration?.title ?? value.display).items.push(item);
    } else if (value?.date) {
      const month = value.date.slice(0, 7);
      bucketFor(month, month).items.push(item);
    } else if (value?.display) {
      bucketFor(value.display, value.display).items.push(item);
    } else {
      undated.push(item);
    }
  }
  const ordered =
    field.dataType === 'ITERATION'
      ? field.iterations
          .map((iteration) => buckets.get(iteration.id))
          .filter((bucket): bucket is ProjectColumn => Boolean(bucket))
          .concat(
            [...buckets.values()].filter(
              (bucket) => !field.iterations.some((iteration) => iteration.id === bucket.key),
            ),
          )
      : [...buckets.values()].sort((a, b) => a.key.localeCompare(b.key));
  if (undated.length) ordered.push({ key: '', label: 'No date', color: 'GRAY', items: undated });
  return ordered;
}
