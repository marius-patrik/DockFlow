import type { VectorDocument, VectorNode } from '../../functions/illustrator/model';
import type { useExportPanel } from './use-export-panel';

/** Export panel state/handlers. Split from ExportPanel.tsx (ratchet
 * god-file split); behaviour is unchanged. */
export type ExportPanelProps = {
  doc: VectorDocument;
  selection: VectorNode[];
  onDoc: (doc: VectorDocument) => void;
  onStatus: (status: string) => void;
};

export type ExportPanelCtx = ReturnType<typeof useExportPanel>;
