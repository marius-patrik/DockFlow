import { omitUndefined } from '@dockflow/lib/omit-undefined';
import { bindTextVariables } from '@dockflow/plugin-vector/functions/illustrator/bind-text-variables';
import { composeParagraph } from '@dockflow/plugin-vector/functions/illustrator/compose-paragraph';
import { defaultHyphenationOptions } from '@dockflow/plugin-vector/functions/illustrator/default-hyphenation-options';
import { defaultTypeAreaOptions } from '@dockflow/plugin-vector/functions/illustrator/default-type-area-options';
import { expandTabs } from '@dockflow/plugin-vector/functions/illustrator/expand-tabs';
import { findFontNodes } from '@dockflow/plugin-vector/functions/illustrator/find-font-nodes';
import { firstBaselineOffset } from '@dockflow/plugin-vector/functions/illustrator/first-baseline-offset';
import { fitHeadlineSize } from '@dockflow/plugin-vector/functions/illustrator/fit-headline-size';
import { fontStatus } from '@dockflow/plugin-vector/functions/illustrator/font-status';
import { layoutAreaInPath } from '@dockflow/plugin-vector/functions/illustrator/layout-area-in-path';
import { leadingOf } from '@dockflow/plugin-vector/functions/illustrator/leading-of';
import {
  nodeSubpaths,
  normalizeDocument,
  type VectorDocument,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { namedInstances } from '@dockflow/plugin-vector/functions/illustrator/named-instances';
import { redefineCharacterStyle } from '@dockflow/plugin-vector/functions/illustrator/redefine-character-style';
import { redefineParagraphStyle } from '@dockflow/plugin-vector/functions/illustrator/redefine-paragraph-style';
import { resolveTextAttrs } from '@dockflow/plugin-vector/functions/illustrator/resolve-text-attrs';
import { selectionRange } from '@dockflow/plugin-vector/functions/illustrator/selection-range';
import { setTouchTypeChar } from '@dockflow/plugin-vector/functions/illustrator/set-touch-type-char';
import { spellcheck } from '@dockflow/plugin-vector/functions/illustrator/spellcheck';
import { threadPorts } from '@dockflow/plugin-vector/functions/illustrator/thread-ports';
import { typeAreaCells } from '@dockflow/plugin-vector/functions/illustrator/type-area-cells';
import { STYLISTIC_SETS } from '@dockflow/plugin-vector/functions/illustrator/type-system';
import { replaceFont } from '@dockflow/plugin-vector/functions/illustrator/type-system-replace-font';
import { verticalMetrics } from '@dockflow/plugin-vector/functions/illustrator/vertical-metrics';
import { wrapExclusionSpans } from '@dockflow/plugin-vector/functions/illustrator/wrap-exclusion-spans';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { jsonObjectWithinBytes } from './json-object-within-bytes';
import { listFonts } from './list-fonts';
import { protectedProcedure } from './procedure';

/** Illustrator slice-25 procedures (parity §10 Type), auto-MCP. */
const documentInput = jsonObjectWithinBytes(16 * 1024 * 1024);
const doc = (input: { document: unknown }): VectorDocument => normalizeDocument(input.document);
const id = z.string().min(1).max(200);
const num = z.number().finite();

function textNode(document: VectorDocument, nodeId: string) {
  const node = document.nodes.find((n) => n.id === nodeId && n.kind === 'text');
  if (!node || node.kind !== 'text')
    throw new TRPCError({ code: 'NOT_FOUND', message: 'Text node not found' });
  return node;
}
/** Rough advance estimate; HarfBuzz layout stays in illustrator-text. */
const estimate = (fontSize: number) => (text: string) => text.length * fontSize * 0.52;

export const illustratorTypeProcedures = {
  typeLayout: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeId: id,
        mode: z.enum(['area-in-path', 'wrap', 'cells', 'compose', 'tabs']).default('compose'),
        availableWidth: num.positive().max(100000).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      const node = textNode(document, input.nodeId);
      const { character, paragraph } = resolveTextAttrs(document, node);
      const measure = estimate(character.fontSize);
      const area = node.typeArea ?? defaultTypeAreaOptions();
      switch (input.mode) {
        case 'area-in-path': {
          const host = node.areaPathSubpaths ?? node.pathSubpaths;
          if (!host?.length)
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'No area path on node' });
          return {
            ...layoutAreaInPath(node.text, host, {
              origin: { x: node.x, y: node.y },
              leading: leadingOf(character),
              firstBaselineOffset: firstBaselineOffset(area, character.fontSize),
              inset: area.insetSpacing,
              measure,
              hyphenate: paragraph.hyphenate,
              language: paragraph.language,
            }),
            cells: [],
            spans: [],
            composed: [],
            tabbed: [],
          };
        }
        case 'wrap': {
          const around = node.wrap?.aroundNodeId
            ? document.nodes.find((n) => n.id === node.wrap?.aroundNodeId)
            : undefined;
          const frame = { x0: node.x, x1: node.x + (node.width ?? 300) };
          return {
            lines: [],
            overflow: '',
            cells: [],
            spans: around
              ? wrapExclusionSpans(
                  frame,
                  nodeSubpaths(around),
                  node.y + leadingOf(character) / 2,
                  node.wrap?.offset ?? 0,
                  node.wrap?.invert ?? false,
                )
              : [frame],
            composed: [],
            tabbed: [],
          };
        }
        case 'cells':
          return {
            lines: [],
            overflow: '',
            cells: typeAreaCells(
              { x: node.x, y: node.y, width: node.width ?? 300, height: node.height ?? 200 },
              area,
            ),
            spans: [],
            composed: [],
            tabbed: [],
          };
        case 'tabs':
          return {
            lines: [],
            overflow: '',
            cells: [],
            spans: [],
            composed: [],
            tabbed: node.text
              .split('\n')
              .flatMap((line) => expandTabs(line, paragraph.tabs ?? [], measure)),
          };
        default:
          return {
            lines: [],
            overflow: '',
            cells: [],
            spans: [],
            composed: composeParagraph(
              node.text,
              measure,
              input.availableWidth ?? node.width ?? 300,
              omitUndefined({
                hyphenation: paragraph.hyphenate
                  ? (paragraph.hyphenation ?? defaultHyphenationOptions())
                  : undefined,
                language: paragraph.language,
                justification: paragraph.justification,
              }),
            ),
            tabbed: [],
          };
      }
    }),
  typeOp: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        op: z.enum([
          'touch-type',
          'fit-headline',
          'redefine-character-style',
          'redefine-paragraph-style',
          'bind-variables',
          'make-wrap',
          'release-wrap',
          'replace-font',
          'selection-range',
        ]),
        nodeId: id.optional(),
        styleId: id.optional(),
        index: z.number().int().min(0).max(100000).optional(),
        offset: z.number().int().min(0).max(1000000).optional(),
        granularity: z.enum(['character', 'word', 'line', 'paragraph', 'story']).default('word'),
        patch: z
          .object({
            dx: num.optional(),
            dy: num.optional(),
            scaleX: num.optional(),
            scaleY: num.optional(),
            rotation: num.optional(),
          })
          .optional(),
        variables: z.record(z.string(), z.string()).optional(),
        aroundNodeId: id.optional(),
        wrapOffset: num.min(0).max(1000).default(6),
        invertWrap: z.boolean().default(false),
        fromFont: z.string().min(1).max(200).optional(),
        toFont: z.string().min(1).max(200).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      let document = doc(input);
      let extra: Record<string, unknown> = {};
      const needNode = () => {
        if (!input.nodeId)
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'nodeId is required' });
        return textNode(document, input.nodeId);
      };
      switch (input.op) {
        case 'touch-type': {
          const node = setTouchTypeChar(
            needNode(),
            input.index ?? 0,
            omitUndefined(input.patch ?? {}),
          );
          document = {
            ...document,
            nodes: document.nodes.map((n) => (n.id === node.id ? node : n)),
          };
          break;
        }
        case 'fit-headline': {
          const node = needNode();
          const size = fitHeadlineSize(node.text, node.width ?? 300, estimate);
          document = {
            ...document,
            nodes: document.nodes.map((n) =>
              n.id === node.id && n.kind === 'text'
                ? {
                    ...n,
                    fontSize: size,
                    character: { ...n.character, fontSize: size },
                    glyphSubpaths: undefined,
                  }
                : n,
            ),
          };
          extra = { fontSize: size };
          break;
        }
        case 'redefine-character-style':
        case 'redefine-paragraph-style': {
          if (!input.styleId || !input.nodeId)
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'styleId and nodeId required' });
          document =
            input.op === 'redefine-character-style'
              ? redefineCharacterStyle(document, input.styleId, input.nodeId)
              : redefineParagraphStyle(document, input.styleId, input.nodeId);
          break;
        }
        case 'bind-variables': {
          const node = needNode();
          const bound = bindTextVariables(node.text, input.variables ?? {});
          document = {
            ...document,
            nodes: document.nodes.map((n) =>
              n.id === node.id && n.kind === 'text'
                ? { ...n, text: bound.text, glyphSubpaths: undefined }
                : n,
            ),
          };
          extra = { missing: bound.missing };
          break;
        }
        case 'make-wrap':
        case 'release-wrap': {
          const node = needNode();
          document = {
            ...document,
            nodes: document.nodes.map((n) =>
              n.id === node.id && n.kind === 'text'
                ? {
                    ...n,
                    wrap:
                      input.op === 'make-wrap'
                        ? {
                            aroundNodeId: input.aroundNodeId,
                            offset: input.wrapOffset,
                            invert: input.invertWrap,
                          }
                        : undefined,
                  }
                : n,
            ),
          };
          break;
        }
        case 'replace-font': {
          if (!input.fromFont || !input.toFont)
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'fromFont and toFont required' });
          extra = { replacedNodeIds: findFontNodes(document, input.fromFont) };
          document = replaceFont(document, input.fromFont, input.toFont);
          break;
        }
        case 'selection-range': {
          const node = needNode();
          extra = { range: selectionRange(node.text, input.offset ?? 0, input.granularity) };
          break;
        }
      }
      return { document, ...extra, ports: threadPorts(document) };
    }),
  typeCheck: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        language: z.string().min(2).max(12).default('en'),
        userDictionary: z.array(z.string().max(80)).max(5000).default([]),
        axes: z.record(z.string(), z.object({ min: num, default: num, max: num })).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      const texts = document.nodes.filter((n) => n.kind === 'text');
      const installed = listFonts().map((f) => f.family);
      return {
        spell: texts.flatMap((n) =>
          n.kind === 'text'
            ? spellcheck(n.text, input.language, input.userDictionary).map((issue) => ({
                nodeId: n.id,
                ...issue,
              }))
            : [],
        ),
        fonts: fontStatus(
          texts.flatMap((n) => (n.kind === 'text' ? [n.character?.fontFamily ?? 'Noto Sans'] : [])),
          installed,
        ),
        installedFamilies: installed,
        stylisticSets: STYLISTIC_SETS,
        namedInstances: input.axes ? namedInstances(input.axes) : [],
        vertical: texts.flatMap((n) => (n.kind === 'text' ? verticalMetrics(n.text) : [])),
        ports: threadPorts(document),
      };
    }),
};
