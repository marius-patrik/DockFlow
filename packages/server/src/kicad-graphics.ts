/**
 * KiCad board graphics procedures (slice 25): graphic creation, outline
 * analysis/sources, dimensions, barcodes (QR matrix generated here with
 * the stack's `qrcode` dependency), stackup/drill tables and origins.
 * Spread into the kicad router as `kicad.graphics.*`, auto-MCP.
 */

import {
  analyseOutline,
  barcodeModules,
  convertGraphicToOutline,
  createGraphic,
  dimensionGeometry,
  drillTable,
  GRAPHIC_KINDS,
  GRAPHIC_LAYERS,
  normalizeGraphic,
  originMarkers,
  outlineFromFootprint,
  outlineFromGraphics,
  stackupTable,
} from '@dockflow/plugin-pcb/functions/board-graphics';
import { importDxf } from '@dockflow/plugin-pcb/functions/interchange';
import QRCode from 'qrcode';
import { z } from 'zod';
import { boardInput, pointInput, toBoard } from './kicad-board-input';
import { protectedProcedure, t } from './procedure';

const uuid = z.string().max(64);

function qrModules(content: string): string[] {
  const qr = QRCode.create(content, { errorCorrectionLevel: 'M' });
  const size = qr.modules.size;
  const rows: string[] = [];
  for (let y = 0; y < size; y += 1) {
    let row = '';
    for (let x = 0; x < size; x += 1) row += qr.modules.data[y * size + x] ? '1' : '0';
    rows.push(row);
  }
  return rows;
}

export const kicadGraphicsRouter = t.router({
  catalogue: protectedProcedure.query(() => ({
    kinds: GRAPHIC_KINDS,
    layers: GRAPHIC_LAYERS,
    dimensionKinds: ['aligned', 'orthogonal', 'leader', 'radial', 'angular'],
    barcodeFormats: ['qr', 'code39', 'ean13'],
  })),
  create: protectedProcedure.input(z.object({ graphic: z.unknown() })).mutation(({ input }) => {
    const graphic = createGraphic(input.graphic);
    if (graphic.kind === 'barcode' && graphic.barcode?.format === 'qr')
      graphic.barcode.modules = qrModules(graphic.barcode.content);
    return { graphic };
  }),
  add: protectedProcedure
    .input(z.object({ board: boardInput, graphic: z.unknown() }))
    .mutation(({ input }) => {
      const board = toBoard(input.board);
      const graphic = createGraphic(input.graphic);
      if (graphic.kind === 'barcode' && graphic.barcode?.format === 'qr')
        graphic.barcode.modules = qrModules(graphic.barcode.content);
      return { board: { ...board, graphics: [...board.graphics, graphic] }, graphic };
    }),
  outline: protectedProcedure
    .input(z.object({ board: boardInput }))
    .query(({ input }) => analyseOutline(toBoard(input.board))),
  outlineFromDxf: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        dxfText: z.string().max(5_000_000),
        replace: z.boolean().default(true),
      }),
    )
    .mutation(({ input }) => {
      const imported = importDxf(input.dxfText).board.graphics;
      const board = outlineFromGraphics(toBoard(input.board), imported, input.replace);
      return { board, report: analyseOutline(board) };
    }),
  outlineFromFootprint: protectedProcedure
    .input(z.object({ board: boardInput, footprintUuid: uuid }))
    .mutation(({ input }) => {
      const board = outlineFromFootprint(toBoard(input.board), input.footprintUuid);
      return { board, report: analyseOutline(board) };
    }),
  convertToOutline: protectedProcedure
    .input(z.object({ board: boardInput, graphicUuid: uuid }))
    .mutation(({ input }) => {
      const board = convertGraphicToOutline(toBoard(input.board), input.graphicUuid);
      return { board, report: analyseOutline(board) };
    }),
  dimension: protectedProcedure
    .input(z.object({ graphic: z.unknown() }))
    .query(({ input }) => dimensionGeometry(normalizeGraphic(input.graphic))),
  barcode: protectedProcedure
    .input(
      z.object({
        format: z.enum(['qr', 'code39', 'ean13']),
        content: z.string().min(1).max(500),
      }),
    )
    .query(({ input }) => ({
      format: input.format,
      content: input.content,
      modules:
        input.format === 'qr'
          ? qrModules(input.content)
          : barcodeModules(input.format, input.content),
    })),
  table: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        kind: z.enum(['stackup', 'drill']),
        stackup: z
          .array(
            z.object({
              name: z.string().max(40),
              material: z.string().max(80).optional(),
              thicknessMm: z.number().optional(),
            }),
          )
          .max(64)
          .optional(),
        layer: z.string().max(20).default('Dwgs.User'),
        at: pointInput.default([0, 0]),
      }),
    )
    .mutation(({ input }) => {
      const board = toBoard(input.board);
      const rows =
        input.kind === 'drill'
          ? drillTable(board)
          : stackupTable(
              input.stackup ??
                board.layers.map((layer) => ({ name: layer.name, thicknessMm: undefined })),
            );
      const graphic = createGraphic({
        kind: 'table',
        layer: input.layer,
        start: input.at,
        end: input.at,
        width: 0.15,
        table: {
          rows,
          columnWidths: (rows[0] ?? []).map(() => 25),
          rowHeight: 5,
        },
      });
      return { board: { ...board, graphics: [...board.graphics, graphic] }, graphic, rows };
    }),
  origins: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        boardOrigin: pointInput.optional(),
        drillOrigin: pointInput.optional(),
      }),
    )
    .mutation(({ input }) => {
      const board = toBoard(input.board);
      const origins = {
        board: input.boardOrigin ?? board.origins?.board ?? ([0, 0] as [number, number]),
        drill: input.drillOrigin ?? board.origins?.drill ?? ([0, 0] as [number, number]),
      };
      const next = { ...board, origins };
      return { board: next, markers: originMarkers(next) };
    }),
});
