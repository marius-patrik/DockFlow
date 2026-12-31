import type { VectorDocument, VectorNode } from '../../functions/illustrator/model';

export interface EffectMenuContext {
  doc: VectorDocument;
  selection: VectorNode[];
  commit: (next: VectorDocument) => void;
  setSidebarTab: (tab: 'effects') => void;
  setStatus: (status: string) => void;
}
