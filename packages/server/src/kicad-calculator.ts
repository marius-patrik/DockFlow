import { attenuator } from '@dockflow/client/lib/kicad/attenuator';
import { boardProperties } from '@dockflow/client/lib/kicad/board-properties';
import { calculatorSummary } from '@dockflow/client/lib/kicad/calculator-summary';
import { chipLandPattern } from '@dockflow/client/lib/kicad/chip-land-pattern';
import { coax } from '@dockflow/client/lib/kicad/coax';
import { coplanarWaveguide } from '@dockflow/client/lib/kicad/coplanar-waveguide';
import { eSeriesFinder } from '@dockflow/client/lib/kicad/e-series-finder';
import { electricalSpacing } from '@dockflow/client/lib/kicad/electrical-spacing';
import { fixedRegulator } from '@dockflow/client/lib/kicad/fixed-regulator';
import { microstrip } from '@dockflow/client/lib/kicad/microstrip';
import { rectangularWaveguide } from '@dockflow/client/lib/kicad/rectangular-waveguide';
import { reflection } from '@dockflow/client/lib/kicad/reflection';
import { regulatorDivider } from '@dockflow/client/lib/kicad/regulator-divider';
import { resistorColourDecode } from '@dockflow/client/lib/kicad/resistor-colour-decode';
import { resistorColourEncode } from '@dockflow/client/lib/kicad/resistor-colour-encode';
import { rfConversions } from '@dockflow/client/lib/kicad/rf-conversions';
import { stripline } from '@dockflow/client/lib/kicad/stripline';
import { trackCurrentCapacity } from '@dockflow/client/lib/kicad/track-current-capacity';
import { trackWidth } from '@dockflow/client/lib/kicad/track-width';
import { twistedPair } from '@dockflow/client/lib/kicad/twisted-pair';
import { viaProperties } from '@dockflow/client/lib/kicad/via-properties';
import { z } from 'zod';
import { protectedProcedure, t } from './procedure';

/** KiCad calculator tools (see kicad.ts for the combined router). */
export const kicadCalculatorRouter = t.router({
  trackWidth: protectedProcedure
    .input(
      z.object({
        currentA: z.number(),
        temperatureRiseC: z.number(),
        copperThicknessUm: z.number(),
        layer: z.enum(['external', 'internal']),
        lengthMm: z.number().optional(),
        ambientC: z.number().optional(),
      }),
    )
    .mutation(({ input }) => {
      const result = trackWidth(input);
      return { ...result, summary: calculatorSummary('Track width', result) };
    }),
  trackCurrentCapacity: protectedProcedure
    .input(
      z.object({
        widthMm: z.number(),
        copperThicknessUm: z.number(),
        temperatureRiseC: z.number(),
        layer: z.enum(['external', 'internal']),
      }),
    )
    .mutation(({ input }) => trackCurrentCapacity(input)),
  via: protectedProcedure
    .input(
      z.object({
        drillMm: z.number(),
        platingThicknessUm: z.number(),
        boardThicknessMm: z.number(),
        temperatureRiseC: z.number().optional(),
      }),
    )
    .mutation(({ input }) => viaProperties(input)),
  electricalSpacing: protectedProcedure
    .input(
      z.object({
        voltageV: z.number(),
        location: z.enum(['internal', 'externalUncoated', 'externalCoated']),
      }),
    )
    .mutation(({ input }) => electricalSpacing(input)),
  microstrip: protectedProcedure
    .input(
      z.object({
        widthMm: z.number(),
        heightMm: z.number(),
        thicknessUm: z.number().optional(),
        dielectricConstant: z.number(),
        frequencyGhz: z.number().optional(),
      }),
    )
    .mutation(({ input }) => microstrip(input)),
  stripline: protectedProcedure
    .input(
      z.object({
        widthMm: z.number(),
        planeSpacingMm: z.number(),
        thicknessUm: z.number().optional(),
        dielectricConstant: z.number(),
      }),
    )
    .mutation(({ input }) => stripline(input)),
  coplanarWaveguide: protectedProcedure
    .input(
      z.object({
        widthMm: z.number(),
        gapMm: z.number(),
        heightMm: z.number(),
        dielectricConstant: z.number(),
        grounded: z.boolean(),
      }),
    )
    .mutation(({ input }) => coplanarWaveguide(input)),
  twistedPair: protectedProcedure
    .input(
      z.object({
        wireDiameterMm: z.number(),
        separationMm: z.number(),
        dielectricConstant: z.number(),
      }),
    )
    .mutation(({ input }) => twistedPair(input)),
  coax: protectedProcedure
    .input(
      z.object({
        innerDiameterMm: z.number(),
        outerDiameterMm: z.number(),
        dielectricConstant: z.number(),
      }),
    )
    .mutation(({ input }) => coax(input)),
  rectangularWaveguide: protectedProcedure
    .input(
      z.object({ broadWallMm: z.number(), narrowWallMm: z.number(), frequencyGhz: z.number() }),
    )
    .mutation(({ input }) => rectangularWaveguide(input)),
  attenuator: protectedProcedure
    .input(
      z.object({
        topology: z.enum(['pi', 't', 'bridged-t']),
        attenuationDb: z.number(),
        impedanceOhm: z.number(),
      }),
    )
    .mutation(({ input }) => attenuator(input)),
  reflection: protectedProcedure
    .input(z.object({ vswr: z.number().optional(), returnLossDb: z.number().optional() }))
    .mutation(({ input }) => reflection(input)),
  regulatorDivider: protectedProcedure
    .input(
      z.object({
        referenceV: z.number(),
        targetOutputV: z.number(),
        r1Ohm: z.number(),
        adjustCurrentUa: z.number().optional(),
      }),
    )
    .mutation(({ input }) => regulatorDivider(input)),
  fixedRegulator: protectedProcedure
    .input(z.object({ part: z.string().max(20), inputV: z.number(), loadCurrentA: z.number() }))
    .mutation(({ input }) => fixedRegulator(input)),
  eSeriesFinder: protectedProcedure
    .input(
      z.object({ targetOhm: z.number(), series: z.enum(['E6', 'E12', 'E24', 'E96']).optional() }),
    )
    .mutation(({ input }) => eSeriesFinder(input)),
  resistorColourDecode: protectedProcedure
    .input(z.object({ bands: z.array(z.string().max(20)).min(4).max(5) }))
    .mutation(({ input }) => resistorColourDecode(input.bands)),
  resistorColourEncode: protectedProcedure
    .input(
      z.object({
        resistanceOhm: z.number(),
        tolerancePercent: z.number(),
        bands: z.union([z.literal(4), z.literal(5)]).optional(),
      }),
    )
    .mutation(({ input }) => resistorColourEncode(input)),
  rfConversions: protectedProcedure
    .input(
      z.object({
        frequencyMhz: z.number(),
        powerDbm: z.number().optional(),
        dielectricConstant: z.number().optional(),
      }),
    )
    .mutation(({ input }) => rfConversions(input)),
  boardProperties: protectedProcedure
    .input(
      z.object({
        widthMm: z.number(),
        heightMm: z.number(),
        copperThicknessUm: z.number(),
        coveragePercent: z.number().optional(),
        padDiameterMm: z.number().optional(),
        drillMm: z.number().optional(),
        etchDepthUm: z.number().optional(),
        etchUndercutUm: z.number().optional(),
      }),
    )
    .mutation(({ input }) => boardProperties(input)),
  chipLandPattern: protectedProcedure
    .input(
      z.object({
        bodyLengthMm: z.number(),
        bodyWidthMm: z.number(),
        terminalLengthMm: z.number(),
        density: z.enum(['A', 'B', 'C']),
      }),
    )
    .mutation(({ input }) => chipLandPattern(input)),
});
