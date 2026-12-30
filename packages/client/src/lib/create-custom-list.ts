import { parseCustomListEntries } from './parse-custom-list-entries';
import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { type SheetCustomList } from '@dockflow/plugin-sheet/functions/sheet-sort-filter';
import { clone } from './sheet-sort-filter-clone';

/**
 * Create a named custom sort list on the workbook (Excel: File > Options
 * > Advanced > Edit Custom Lists). Reserved built-in names and duplicate
 * names (case-insensitive) are refused, never silently overwritten.
 */
export function createCustomList(
  workbook: SheetWorkbook,
  name: string,
  entries: string | readonly string[],
): { workbook: SheetWorkbook; list: SheetCustomList } {
  const cleanName = name.trim();
  if (!cleanName) throw new Error('Custom list name is required');
  if (['weekdays', 'months'].includes(cleanName.toLowerCase()))
    throw new Error(`"${cleanName}" is a built-in custom list`);
  const cleanEntries = parseCustomListEntries(entries);
  if (cleanEntries.length === 0) throw new Error('Custom list needs at least one entry');
  if (workbook.customLists.some((l) => l[0]?.toLowerCase() === cleanName.toLowerCase()))
    throw new Error(`Custom list "${cleanName}" already exists`);
  const next = clone(workbook);
  next.customLists = [...next.customLists, [cleanName, ...cleanEntries]];
  return { workbook: next, list: { name: cleanName, entries: cleanEntries } };
}
