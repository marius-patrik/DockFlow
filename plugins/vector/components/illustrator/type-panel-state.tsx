import type { TextNode, VectorDocument } from '../../functions/illustrator/model';
import type { useTypePanel } from './use-type-panel';

/** Type panel helpers and state/handlers. Split from TypePanel.tsx
 * (ratchet god-file split); behaviour is unchanged. */
export type TypePanelProps = {
  doc: VectorDocument;
  node: TextNode | null;
  selection: { id: string; kind: string }[];
  onDoc: (doc: VectorDocument) => void;
  onApplyText: (doc: VectorDocument, nodeId: string) => void;
  onStatus: (status: string) => void;
};

export const FEATURES: [string, string][] = [
  ['liga', 'Standard ligatures'],
  ['dlig', 'Discretionary ligatures'],
  ['calt', 'Contextual alternates'],
  ['swsh', 'Swash'],
  ['salt', 'Stylistic alternates'],
  ['titl', 'Titling alternates'],
  ['ordn', 'Ordinals'],
  ['frac', 'Fractions'],
  ['zero', 'Slashed zero'],
  ['tnum', 'Tabular figures'],
  ['pnum', 'Proportional figures'],
  ['lnum', 'Lining figures'],
  ['onum', 'Oldstyle figures'],
  ['sups', 'Superscript'],
  ['subs', 'Subscript'],
  ['numr', 'Numerator'],
  ['dnom', 'Denominator'],
  ['sinf', 'Scientific inferiors'],
  ['ss01', 'Stylistic set 1'],
  ['ss02', 'Stylistic set 2'],
  ['ss03', 'Stylistic set 3'],
  ['ss04', 'Stylistic set 4'],
  ['ss05', 'Stylistic set 5'],
  ...Array.from({ length: 15 }, (_, i) => {
    const n = i + 6;
    return [`ss${String(n).padStart(2, '0')}`, `Stylistic set ${n}`] as [string, string];
  }),
];

type TypePanelCtx = ReturnType<typeof useTypePanel>;

/** Context after the panel's early return: node/character/paragraph set. */
export type TypePanelReadyCtx = Omit<TypePanelCtx, 'node' | 'character' | 'paragraph'> & {
  node: TextNode;
  character: NonNullable<TypePanelCtx['character']>;
  paragraph: NonNullable<TypePanelCtx['paragraph']>;
};
