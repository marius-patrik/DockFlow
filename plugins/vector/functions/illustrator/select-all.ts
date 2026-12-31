import type { VectorDocument } from './model';
import { selectableTopLevel } from './selectable-top-level';

export const selectAll = (doc: VectorDocument): string[] => selectableTopLevel(doc);
