export interface CadBomRow {
  item: number;
  partNumber: string;
  name: string;
  definitionId: string;
  quantity: number;
  material: string;
  volumeEachMm3: number;
  massEachGrams: number | null;
  massTotalGrams: number | null;
}
