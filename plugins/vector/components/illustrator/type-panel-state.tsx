import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import type {
  CharacterAttrs,
  ParagraphAttrs,
  TextNode,
  VectorDocument,
} from '../../functions/illustrator/model';
import { resolveTextAttrs } from '../../functions/illustrator/text';
import { getVectorHost } from '../vector-host/get-vector-host';
import { panelHeading, panelSection } from './panel-controls';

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

export function Num({
  label,
  value,
  step = 1,
  onCommit,
}: {
  label: string;
  value: number;
  step?: number | undefined;
  onCommit: (v: number) => void;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex items-center justify-between gap-2 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <NumericInput
        id={id}
        aria-label={label}
        step={step}
        value={value}
        className="h-7 w-20 px-1 py-0.5 text-end text-xs"
        onChange={(v) => {
          if (v !== value) onCommit(v);
        }}
      />
    </label>
  );
}
export function Sel({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: [string, string][];
  onChange: (v: string) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-2 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <ChoiceSelect
        value={value}
        className="max-w-36 rounded border bg-transparent px-1 py-0.5"
        onValueChange={(e) => onChange(e)}
      >
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </ChoiceSelect>
    </label>
  );
}
export function Check({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-(--inspector-row-gap) text-(length:--inspector-label-font-size)">
      <Checkbox checked={value} onCheckedChange={(e) => onChange(e)} />
      {label}
    </label>
  );
}
export const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className={`${panelSection} border-b`}>
    <div className={panelHeading}>{title}</div>
    {children}
  </div>
);

export function useTypePanel(props: TypePanelProps) {
  const { doc, node, selection, onApplyText } = props;
  const trpc = getVectorHost().useTrpc();
  const fontsQuery = useQuery({ ...trpc.illustrator.fonts.queryOptions(), retry: false });
  const [glyphQuery, setGlyphQuery] = useState('');
  const { character, paragraph } = node
    ? resolveTextAttrs(doc, node)
    : { character: null, paragraph: null };
  const glyphsQuery = useQuery({
    ...trpc.illustrator.glyphs.queryOptions({
      fontFamily: character?.fontFamily ?? 'Noto Sans',
      query: glyphQuery,
      offset: 0,
      limit: 96,
    }),
    retry: false,
    enabled: Boolean(node),
  });
  const setChar = (patch: Partial<CharacterAttrs>) => {
    if (!node) return;
    onApplyText(
      {
        ...doc,
        nodes: doc.nodes.map((n) =>
          n.id === node.id && n.kind === 'text'
            ? {
                ...n,
                fontSize: patch.fontSize ?? n.fontSize,
                character: { ...n.character, ...patch },
                glyphSubpaths: undefined,
              }
            : n,
        ),
      },
      node.id,
    );
  };
  const setPara = (patch: Partial<ParagraphAttrs>) => {
    if (!node) return;
    onApplyText(
      {
        ...doc,
        nodes: doc.nodes.map((n) =>
          n.id === node.id && n.kind === 'text'
            ? { ...n, paragraph: { ...n.paragraph, ...patch }, glyphSubpaths: undefined }
            : n,
        ),
      },
      node.id,
    );
  };
  const setText = (text: string) => {
    if (!node) return;
    onApplyText(
      {
        ...doc,
        nodes: doc.nodes.map((n) =>
          n.id === node.id && n.kind === 'text'
            ? { ...n, text, name: text.slice(0, 24) || n.name, glyphSubpaths: undefined }
            : n,
        ),
      },
      node.id,
    );
  };
  const replaceNode = (next: TextNode) => {
    if (!node) return;
    onApplyText({ ...doc, nodes: doc.nodes.map((n) => (n.id === node.id ? next : n)) }, node.id);
  };
  const fonts = fontsQuery.data ?? [{ family: 'Noto Sans', styles: ['Regular'] }];
  const availableFeatures = new Set(glyphsQuery.data?.features ?? []);
  const axes = (glyphsQuery.data?.axes ?? {}) as Record<
    string,
    { min: number; max: number; default: number }
  >;
  const areaSelection = selection.filter((s) => s.kind === 'text');

  return {
    ...props,
    trpc,
    fontsQuery,
    glyphQuery,
    setGlyphQuery,
    character,
    paragraph,
    glyphsQuery,
    setChar,
    setPara,
    setText,
    replaceNode,
    fonts,
    availableFeatures,
    axes,
    areaSelection,
  };
}

type TypePanelCtx = ReturnType<typeof useTypePanel>;

/** Context after the panel's early return: node/character/paragraph set. */
export type TypePanelReadyCtx = Omit<TypePanelCtx, 'node' | 'character' | 'paragraph'> & {
  node: TextNode;
  character: NonNullable<TypePanelCtx['character']>;
  paragraph: NonNullable<TypePanelCtx['paragraph']>;
};
