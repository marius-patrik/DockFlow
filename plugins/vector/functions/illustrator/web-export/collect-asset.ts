import { type ExportAsset, newId, type VectorDocument } from '../model';
import { defaultExportRows } from './default-export-rows';

/** Collect the selection as a new export asset (Asset Export panel). */
export function collectAsset(
  doc: VectorDocument,
  nodeIds: string[],
  name?: string | undefined,
): VectorDocument {
  const first = doc.nodes.find((n) => nodeIds.includes(n.id));
  const asset: ExportAsset = {
    id: newId('asset'),
    name: name || first?.name || `Asset ${doc.assets.length + 1}`,
    nodeIds,
    rows: defaultExportRows(),
  };
  return { ...doc, assets: [...doc.assets, asset] };
}
