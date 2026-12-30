/**
 * Shared board zod input for the kicad routers (extracted slice 9 so
 * `kicad.setup.*` and `kicad.board.*` validate the identical shape).
 */

import type { Board } from '@dockflow/plugin-pcb/functions/board';
import { z } from 'zod';

export const pointInput = z.tuple([z.number(), z.number()]);
export const boardInput = z.object({
  uuid: z.string().max(64),
  thickness: z.number(),
  layers: z
    .array(z.object({ id: z.number(), name: z.string().max(40), type: z.string().max(20) }))
    .max(64),
  nets: z.array(z.object({ id: z.number(), name: z.string().max(200) })).max(10000),
  footprints: z
    .array(
      z.object({
        uuid: z.string().max(64),
        libId: z.string().max(200),
        reference: z.string().max(64),
        value: z.string().max(200),
        x: z.number(),
        y: z.number(),
        angle: z.number(),
        layer: z.string().max(20),
        locked: z.boolean().optional(),
        symbolPath: z.string().max(200).optional(),
        fields: z.record(z.string().max(100), z.string().max(500)).optional(),
        dnp: z.boolean().optional(),
        excludeFromBom: z.boolean().optional(),
        excludeFromPos: z.boolean().optional(),
        excludeFromSim: z.boolean().optional(),
        boardOnly: z.boolean().optional(),
        propertyUuids: z.record(z.string().max(100), z.string().max(64)).optional(),
        courtyardWidth: z.number(),
        courtyardHeight: z.number(),
        pads: z
          .array(
            z.object({
              number: z.string().max(20),
              type: z.enum(['smd', 'thru_hole']),
              shape: z.enum(['rect', 'circle', 'oval', 'roundrect']),
              x: z.number(),
              y: z.number(),
              width: z.number(),
              height: z.number(),
              drill: z.number().optional(),
              layers: z.array(z.string().max(20)).max(8),
              netId: z.number(),
              uuid: z.string().max(64).optional(),
            }),
          )
          .max(2000),
      }),
    )
    .max(10000),
  tracks: z
    .array(
      z.object({
        uuid: z.string().max(64),
        start: pointInput,
        end: pointInput,
        width: z.number(),
        layer: z.string().max(20),
        netId: z.number(),
        locked: z.boolean().optional(),
      }),
    )
    .max(100000),
  vias: z
    .array(
      z.object({
        uuid: z.string().max(64),
        x: z.number(),
        y: z.number(),
        size: z.number(),
        drill: z.number(),
        layers: z.tuple([z.string().max(20), z.string().max(20)]),
        netId: z.number(),
        locked: z.boolean().optional(),
      }),
    )
    .max(50000),
  zones: z
    .array(
      z.object({
        uuid: z.string().max(64),
        netId: z.number(),
        layer: z.string().max(20),
        priority: z.number(),
        clearance: z.number(),
        polygon: z.array(pointInput).max(10000),
        name: z.string().max(200).optional(),
        layers: z.array(z.string().max(20)).max(32).optional(),
        hatch: z.enum(['none', 'edge', 'full']).optional(),
        hatchPitch: z.number().optional(),
        padConnection: z.enum(['thermal', 'solid', 'none', 'thru-hole-thermal']).optional(),
        minThickness: z.number().optional(),
        filledAreasThickness: z.boolean().optional(),
        fillEnabled: z.boolean().optional(),
        fillMode: z.enum(['solid', 'hatched']).optional(),
        hatchThickness: z.number().optional(),
        hatchGap: z.number().optional(),
        hatchOrientation: z.number().optional(),
        thermalGap: z.number().optional(),
        thermalBridgeWidth: z.number().optional(),
        thermalSpokes: z.number().optional(),
        thermalSpokeAngle: z.number().optional(),
        smoothing: z.enum(['none', 'chamfer', 'fillet']).optional(),
        smoothingRadius: z.number().optional(),
        islandRemoval: z.enum(['always', 'never', 'below-area']).optional(),
        islandAreaMin: z.number().optional(),
        keepout: z
          .object({
            tracks: z.boolean(),
            vias: z.boolean(),
            pads: z.boolean(),
            copperPour: z.boolean(),
            footprints: z.boolean(),
          })
          .optional(),
        filledPolygons: z
          .array(
            z.object({
              layer: z.string().max(20),
              polygon: z.array(pointInput).max(100000),
            }),
          )
          .max(10000)
          .optional(),
      }),
    )
    .max(1000),
  graphics: z
    .array(
      z.object({
        uuid: z.string().max(64),
        kind: z.enum([
          'line',
          'rect',
          'circle',
          'arc',
          'text',
          'textbox',
          'polygon',
          'dimension',
          'barcode',
          'image',
          'table',
        ]),
        layer: z.string().max(20),
        start: pointInput,
        end: pointInput,
        width: z.number(),
        text: z.string().max(500).optional(),
        polygon: z.array(pointInput).max(10000).optional(),
        filled: z.boolean().optional(),
        netId: z.number().optional(),
        mid: pointInput.optional(),
        angle: z.number().optional(),
        strokeType: z.enum(['solid', 'dash', 'dot', 'dash_dot', 'dash_dot_dot']).optional(),
        fontSize: z.number().optional(),
        thickness: z.number().optional(),
        bold: z.boolean().optional(),
        italic: z.boolean().optional(),
        justify: z.enum(['left', 'center', 'right']).optional(),
        mirrored: z.boolean().optional(),
        dimension: z
          .object({
            kind: z.enum(['aligned', 'orthogonal', 'leader', 'radial', 'angular']),
            height: z.number(),
            units: z.enum(['mm', 'mil', 'inch']),
            precision: z.number(),
            prefix: z.string().max(50).optional(),
            suffix: z.string().max(50).optional(),
            textPosition: z.enum(['middle', 'start', 'end']),
            arrowLength: z.number(),
            axis: z.enum(['x', 'y']).optional(),
            third: pointInput.optional(),
          })
          .optional(),
        barcode: z
          .object({
            format: z.enum(['qr', 'code39', 'ean13']),
            content: z.string().max(500),
            modules: z.array(z.string().max(500)).max(500).optional(),
            showText: z.boolean(),
          })
          .optional(),
        image: z.object({ dataUrl: z.string().max(2_000_000), opacity: z.number() }).optional(),
        locked: z.boolean().optional(),
        table: z
          .object({
            rows: z.array(z.array(z.string().max(200)).max(50)).max(200),
            columnWidths: z.array(z.number()).max(50),
            rowHeight: z.number(),
          })
          .optional(),
      }),
    )
    .max(50000),
  setup: z.object({
    clearance: z.number(),
    trackWidth: z.number(),
    viaSize: z.number(),
    viaDrill: z.number(),
  }),
  origins: z.object({ board: pointInput, drill: pointInput }).optional(),
  groups: z
    .array(
      z.object({
        uuid: z.string().max(64),
        name: z.string().max(200),
        members: z.array(z.string().max(64)).max(100000),
      }),
    )
    .max(10000)
    .optional(),
  pageSetup: z
    .object({
      paper: z.string().max(20),
      portrait: z.boolean(),
      marginsMm: z.number().min(0).max(50),
      titleBlock: z.object({
        title: z.string().max(200),
        date: z.string().max(50),
        revision: z.string().max(50),
        company: z.string().max(200),
        comments: z.array(z.string().max(200)).max(9),
      }),
    })
    .optional(),
});
export const toBoard = (input: z.infer<typeof boardInput>): Board => ({ ...input, preserved: [] });
