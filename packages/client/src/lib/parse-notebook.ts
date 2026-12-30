import type { NotebookCell } from '@dockflow/lib/github-code';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';

/** Extract renderable cells from .ipynb JSON; empty on invalid input. */
export function parseNotebook(text: string, maxCells = 100): NotebookCell[] {
  try {
    const parsed = JSON.parse(text) as {
      cells?: Array<{
        cell_type?: string;
        source?: string | string[];
        metadata?: { language?: string };
      }>;
      metadata?: {
        language_info?: { name?: string | undefined };
        kernelspec?: { language?: string };
      };
    };
    const fallbackLanguage =
      parsed.metadata?.language_info?.name ?? parsed.metadata?.kernelspec?.language ?? null;
    return (parsed.cells ?? []).slice(0, maxCells).map((cell) => ({
      type: cell.cell_type === 'markdown' ? 'markdown' : cell.cell_type === 'raw' ? 'raw' : 'code',
      source: Array.isArray(cell.source) ? cell.source.join('') : (cell.source ?? ''),
      language: cell.metadata?.language ?? fallbackLanguage,
    }));
  } catch (error) {
    ignoreCaughtError('parse notebook', error, 'unparseable JSON is the invalid-input outcome');
    return [];
  }
}
