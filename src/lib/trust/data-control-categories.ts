/** Data controls (§21): exact scope per category, export/delete/clear. */
export interface DataControlCategory {
  id: string;
  labelKey: string;
  scopeKey: string;
  actions: Array<'export' | 'delete' | 'clear'>;
  destructive: boolean;
}

export function dataControlCategories(): DataControlCategory[] {
  const cat = (
    id: string,
    actions: DataControlCategory['actions'],
    destructive = false,
  ): DataControlCategory => ({
    id,
    labelKey: `trust.data.${id}.label`,
    scopeKey: `trust.data.${id}.scope`,
    actions,
    destructive,
  });
  return [
    cat('account', ['export', 'delete'], true),
    cat('history', ['export', 'clear']),
    cat('clipboard', ['clear']),
    cat('cache', ['clear']),
    cat('settings', ['export', 'clear']),
  ];
}
