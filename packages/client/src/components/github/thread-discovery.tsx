import type { ThreadFilterFields } from '@/lib/panel-ux/parse-saved-thread-filters';

export type ThreadFilterValue = ThreadFilterFields;

export const EMPTY_THREAD_FILTERS: ThreadFilterValue = {
  query: '',
  label: '',
  author: '',
  assignee: '',
  mentioned: '',
  milestone: '',
  reviewer: '',
  draft: '',
};
