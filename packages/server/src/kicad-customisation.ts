/**
 * Customisation router (slice 19, §13): command catalogue, keymap
 * resolution + conflict detection, themes with contrast reports,
 * preferences normalisation, locale measurement formatting, help and
 * omnibar search, context-target mapping and screen-reader
 * announcements. Auto-projected as `kicad.customisation.*` MCP tools
 * over the same pure engine the panel uses.
 */

import {
  contextCommandIdsFor,
  DEFAULT_PCB_PREFERENCES,
  findKeymapConflicts,
  formatMeasurement,
  markerAnnouncement,
  netAnnouncement,
  normalizePcbPreferences,
  PCB_COMMANDS,
  PCB_CONTEXT_TARGETS,
  PCB_EDITORS,
  PCB_HELP_TOPICS,
  PCB_THEMES,
  parseMeasurement,
  resolveKeymap,
  searchPcbHelp,
  searchPcbOmnibar,
  selectionAnnouncement,
  themeById,
  themeContrastReport,
  validateBinding,
} from '@dockflow/plugin-pcb/functions/customisation';
import { z } from 'zod';
import { protectedProcedure, t } from './procedure';

const presetInput = z.enum(['dockflow', 'kicad']).default('dockflow');
const overridesInput = z.record(z.string().max(128), z.string().max(64)).default({});

export const kicadCustomisationRouter = t.router({
  commands: protectedProcedure
    .input(z.object({ editor: z.string().max(32).optional() }).default({}))
    .query(({ input }) => ({
      editors: PCB_EDITORS,
      commands: input.editor
        ? PCB_COMMANDS.filter(
            (command) => command.editor === input.editor || command.editor === 'global',
          )
        : PCB_COMMANDS,
    })),
  keymap: protectedProcedure
    .input(z.object({ preset: presetInput, overrides: overridesInput }).prefault({}))
    .query(({ input }) => {
      const bindings = resolveKeymap(input.preset, input.overrides);
      return { preset: input.preset, bindings, conflicts: findKeymapConflicts(bindings) };
    }),
  validateBinding: protectedProcedure
    .input(z.object({ binding: z.string().max(64) }))
    .query(({ input }) => ({ binding: input.binding, valid: validateBinding(input.binding) })),
  themes: protectedProcedure.query(() =>
    PCB_THEMES.map((theme) => ({
      id: theme.id,
      label: theme.label,
      kind: theme.kind,
      schematic: theme.schematic,
      board: theme.board,
      contrast: themeContrastReport(theme),
    })),
  ),
  themeContrast: protectedProcedure
    .input(z.object({ themeId: z.string().max(64) }))
    .query(({ input }) => {
      const theme = themeById(input.themeId);
      return { themeId: theme.id, label: theme.label, contrast: themeContrastReport(theme) };
    }),
  defaultPreferences: protectedProcedure.query(() => DEFAULT_PCB_PREFERENCES),
  normalizePreferences: protectedProcedure
    .input(z.object({ preferences: z.unknown() }))
    .mutation(({ input }) => normalizePcbPreferences(input.preferences)),
  formatMeasurement: protectedProcedure
    .input(
      z.object({
        mm: z.number(),
        unit: z.enum(['mm', 'mil', 'inch']).default('mm'),
        locale: z.string().max(35).default('en'),
        decimals: z.number().int().min(0).max(6).default(2),
      }),
    )
    .query(({ input }) => ({
      text: formatMeasurement(input.mm, input.unit, input.locale, input.decimals),
    })),
  parseMeasurement: protectedProcedure
    .input(z.object({ text: z.string().max(64) }))
    .query(({ input }) => ({ mm: parseMeasurement(input.text) })),
  helpSearch: protectedProcedure
    .input(
      z.object({ query: z.string().max(200), limit: z.number().int().min(1).max(50).default(12) }),
    )
    .query(({ input }) => ({
      results: searchPcbHelp(input.query, input.limit),
      topics: PCB_HELP_TOPICS,
    })),
  omnibarSearch: protectedProcedure
    .input(
      z.object({
        query: z.string().max(200),
        symbols: z
          .array(z.object({ libId: z.string().max(200), description: z.string().max(500) }))
          .max(2000)
          .default([]),
        footprints: z
          .array(z.object({ libId: z.string().max(200), description: z.string().max(500) }))
          .max(2000)
          .default([]),
        nets: z.array(z.string().max(200)).max(2000).default([]),
        sheets: z.array(z.string().max(200)).max(500).default([]),
        limit: z.number().int().min(1).max(50).default(18),
      }),
    )
    .query(({ input }) => ({
      entries: searchPcbOmnibar(
        {
          symbols: input.symbols,
          footprints: input.footprints,
          nets: input.nets,
          sheets: input.sheets,
        },
        input.query,
        input.limit,
      ),
    })),
  contextActions: protectedProcedure
    .input(z.object({ target: z.string().max(64) }))
    .query(({ input }) => ({
      target: input.target,
      targets: PCB_CONTEXT_TARGETS,
      commandIds: contextCommandIdsFor(input.target),
    })),
  announce: protectedProcedure
    .input(
      z.object({
        kind: z.enum(['selection', 'net', 'markers']),
        locale: z.string().max(35).default('en'),
        unit: z.enum(['mm', 'mil', 'inch']).default('mm'),
        decimals: z.number().int().min(0).max(6).default(2),
        selection: z
          .object({ label: z.string().max(200), x: z.number(), y: z.number() })
          .nullable()
          .default(null),
        net: z
          .object({ name: z.string().max(200), connections: z.number().int().min(0) })
          .nullable()
          .default(null),
        check: z.string().max(32).default('ERC'),
        markers: z
          .array(z.object({ severity: z.string().max(32), message: z.string().max(500) }))
          .max(100)
          .default([]),
      }),
    )
    .query(({ input }) => ({
      text:
        input.kind === 'selection'
          ? selectionAnnouncement(input.selection, input.locale, input.unit, input.decimals)
          : input.kind === 'net'
            ? netAnnouncement(input.net?.name ?? '', input.net?.connections ?? 0, input.locale)
            : markerAnnouncement(input.markers, input.check, input.locale),
    })),
});
