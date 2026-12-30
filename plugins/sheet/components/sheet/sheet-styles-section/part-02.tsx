import type { SheetWorkbook } from '@/lib/sheet-model';
import type { CellStyleEntry } from '@/lib/sheet-styles';

export interface MergeControlsProps {
  onConflict: 'skip' | 'overwrite' | 'rename';
  setOnConflict: (value: 'skip' | 'overwrite' | 'rename') => void;
  savedWorkbooks?: { id: number; name: string }[] | undefined;
  loadSaved?: ((id: number) => Promise<SheetWorkbook>) | undefined;
  mergeFrom: (source: SheetWorkbook) => void;
  mergeResult: string;
}

export interface StyleGalleryProps {
  categories: string[];
  cellStyles: CellStyleEntry[];
  styleName: string;
  onPick: (style: CellStyleEntry) => void;
}
