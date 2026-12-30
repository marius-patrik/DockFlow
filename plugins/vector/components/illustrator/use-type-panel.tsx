import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { CharacterAttrs, ParagraphAttrs, TextNode } from '../../functions/illustrator/model';
import { resolveTextAttrs } from '../../functions/illustrator/resolve-text-attrs';
import { getVectorHost } from '../vector-host/get-vector-host';
import type { TypePanelProps } from './type-panel-state';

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
