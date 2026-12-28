import type { ToolbarStatusItem } from '@/lib/toolbar';

/**
 * Status-bar detail popover (UX §20 Shell): clicking a status item
 * explains it instead of doing nothing. Contributors supply detail
 * rows as data; this resolver normalises them — blank rows drop,
 * the title falls back to the item label, and an item with nothing
 * to explain resolves to null so it renders inert as before.
 */
export interface ResolvedStatusItemDetail {
  title: string;
  description: string | null;
  rows: { label: string; value: string }[];
}

export function resolveStatusItemDetail(
  item: Pick<ToolbarStatusItem, 'label' | 'detail'>,
): ResolvedStatusItemDetail | null {
  const detail = item.detail;
  if (!detail) return null;
  const rows = (detail.rows ?? [])
    .map((row) => ({ label: row.label.trim(), value: row.value.trim() }))
    .filter((row) => row.label !== '' && row.value !== '');
  const description = detail.description?.trim() || null;
  if (rows.length === 0 && description === null) return null;
  return { title: detail.title?.trim() || item.label, description, rows };
}
