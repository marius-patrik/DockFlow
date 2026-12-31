import { addVersion } from '@dockflow/plugin-vector/functions/illustrator/add-version';
import { applyDocumentSetup } from '@dockflow/plugin-vector/functions/illustrator/apply-document-setup';
import { builtinTemplates } from '@dockflow/plugin-vector/functions/illustrator/builtin-templates';
import { changeColourProfile } from '@dockflow/plugin-vector/functions/illustrator/change-colour-profile';
import { compareVersions } from '@dockflow/plugin-vector/functions/illustrator/compare-versions';
import { createFromSpec } from '@dockflow/plugin-vector/functions/illustrator/create-from-spec';
import { documentFonts } from '@dockflow/plugin-vector/functions/illustrator/document-fonts';
import { documentSetup } from '@dockflow/plugin-vector/functions/illustrator/document-setup';
import { instantiateTemplate } from '@dockflow/plugin-vector/functions/illustrator/instantiate-template';
import {
  INTENT_PRESETS,
  SAVE_FORMATS,
} from '@dockflow/plugin-vector/functions/illustrator/lifecycle';
import { replaceFont } from '@dockflow/plugin-vector/functions/illustrator/lifecycle-replace-font';
import { makeUserTemplate } from '@dockflow/plugin-vector/functions/illustrator/make-user-template';
import { normalizeDocument } from '@dockflow/plugin-vector/functions/illustrator/model';
import { normalizeTemplates } from '@dockflow/plugin-vector/functions/illustrator/normalize-templates';
import { planSave } from '@dockflow/plugin-vector/functions/illustrator/plan-save';
import { specFromPreset } from '@dockflow/plugin-vector/functions/illustrator/spec-from-preset';
import { templateCategories } from '@dockflow/plugin-vector/functions/illustrator/template-categories';
import { z } from 'zod';
import { jsonObjectWithinBytes } from './json-object-within-bytes';
import { protectedProcedure } from './procedure';

/**
 * Illustrator slice-12 procedures (parity §1 file/home lifecycle):
 * new-document presets/spec, templates, save plans, versions,
 * document setup, colour profiles and document fonts — server-side
 * over the shared pure engine, auto-projected as MCP tools.
 */
const documentInput = jsonObjectWithinBytes(16 * 1024 * 1024);
const bleed = z.object({
  top: z.number().min(0).max(2000),
  right: z.number().min(0).max(2000),
  bottom: z.number().min(0).max(2000),
  left: z.number().min(0).max(2000),
});
const spec = z.object({
  name: z.string().max(200).optional(),
  width: z.number().positive().max(100000).optional(),
  height: z.number().positive().max(100000).optional(),
  unit: z.enum(['pt', 'px', 'mm', 'cm', 'in', 'ft-in', 'pica']).optional(),
  orientation: z.enum(['portrait', 'landscape']).optional(),
  artboardCount: z.number().int().min(1).max(1000).optional(),
  columns: z.number().int().min(0).max(100).optional(),
  spacing: z.number().min(0).max(10000).optional(),
  colorMode: z.enum(['rgb', 'cmyk']).optional(),
  rasterEffectsResolution: z.number().min(36).max(1200).optional(),
  previewMode: z.enum(['default', 'outline', 'pixel', 'overprint']).optional(),
  bleed: bleed.optional(),
  bleedLinked: z.boolean().optional(),
});
const session = z.object({
  documentId: z.number().int().nullable(),
  name: z.string().max(200),
  format: z.enum(['ai', 'ait', 'pdf', 'eps', 'svg', 'svgz', 'dxf']),
  readOnly: z.boolean(),
  isCopy: z.boolean(),
  dirty: z.boolean(),
});

export const illustratorLifecycleProcedures = {
  /** Intent presets + save formats for the New/Home surface. */
  lifecycleCatalogue: protectedProcedure.query(() => ({
    presets: INTENT_PRESETS,
    saveFormats: SAVE_FORMATS,
    templates: builtinTemplates().map(({ document: _document, ...rest }) => rest),
    templateCategories: templateCategories(builtinTemplates()),
  })),
  /** New document from an intent preset or a full specification. */
  newDocument: protectedProcedure
    .input(z.object({ presetId: z.string().max(100).optional(), spec: spec.optional() }))
    .mutation(({ input }) => {
      const preset = INTENT_PRESETS.find((p) => p.id === input.presetId);
      const document = createFromSpec({
        ...(preset ? specFromPreset(preset) : {}),
        ...input.spec,
        bleed: input.spec?.bleed ?? (preset ? specFromPreset(preset).bleed : undefined),
      });
      return { document };
    }),
  /** Template gallery: instantiate builtin/user, save current as template. */
  templateDocument: protectedProcedure
    .input(
      z.object({
        action: z.enum(['instantiate-builtin', 'instantiate-user', 'save-as-template']),
        templateId: z.string().max(200).optional(),
        userTemplates: z.array(z.unknown()).max(200).optional(),
        document: documentInput.optional(),
        name: z.string().max(200).optional(),
        category: z.string().max(100).optional(),
      }),
    )
    .mutation(({ input }) => {
      if (input.action === 'save-as-template') {
        if (!input.document) throw new Error('document required');
        return {
          template: makeUserTemplate(
            normalizeDocument(input.document),
            input.name ?? 'Template',
            input.category,
          ),
        };
      }
      const pool =
        input.action === 'instantiate-builtin'
          ? builtinTemplates()
          : normalizeTemplates(input.userTemplates ?? []);
      const template = pool.find((t) => t.id === input.templateId) ?? pool[0];
      if (!template) throw new Error('template not found');
      return { document: instantiateTemplate(template, input.name) };
    }),
  /** Save / Save As / Save a Copy plan with option effects surfaced. */
  savePlan: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        session,
        mode: z.enum(['save', 'save-as', 'save-copy']),
        options: z
          .object({
            format: z.enum(['ai', 'ait', 'pdf', 'eps', 'svg', 'svgz', 'dxf']).optional(),
            compatibility: z.string().max(100).optional(),
            pdfCompatible: z.boolean().optional(),
            embedIccProfile: z.boolean().optional(),
            includeLinkedFiles: z.boolean().optional(),
            fontSubsetThreshold: z.number().min(0).max(100).optional(),
          })
          .optional(),
        newName: z.string().max(200).optional(),
      }),
    )
    .query(({ input }) => ({
      plan: planSave(
        normalizeDocument(input.document),
        input.session,
        input.mode,
        input.options,
        input.newName,
      ),
    })),
  /** Version history: snapshot, compare two documents. */
  documentVersion: protectedProcedure
    .input(
      z.object({
        action: z.enum(['snapshot', 'compare']),
        document: documentInput,
        other: documentInput.optional(),
        label: z.string().max(120).optional(),
      }),
    )
    .mutation(({ input }) => {
      const document = normalizeDocument(input.document);
      if (input.action === 'compare') {
        if (!input.other) throw new Error('other document required');
        return { diff: compareVersions(normalizeDocument(input.other), document) };
      }
      return { versions: addVersion([], document, input.label ?? 'Version') };
    }),
  /** Document Setup read/apply (units, bleed, grid, raster, type). */
  documentSetupFull: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        setup: z
          .object({
            unit: z.enum(['pt', 'px', 'mm', 'cm', 'in', 'ft-in', 'pica']).optional(),
            bleed: bleed.optional(),
            bleedLinked: z.boolean().optional(),
            transparencyGrid: z
              .object({
                show: z.boolean(),
                size: z.number().min(2).max(128),
                light: z.string().max(32),
                dark: z.string().max(32),
              })
              .optional(),
            rasterEffectsResolution: z.number().min(36).max(1200).optional(),
          })
          .optional(),
      }),
    )
    .mutation(({ input }) => {
      const document = input.setup
        ? applyDocumentSetup(normalizeDocument(input.document), input.setup)
        : normalizeDocument(input.document);
      return { document, setup: documentSetup(document) };
    }),
  /** Assign vs convert colour profile / colour-mode switch preview. */
  colourProfile: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        mode: z.enum(['rgb', 'cmyk']),
        profile: z.string().max(100),
        action: z.enum(['assign', 'convert']),
        intent: z
          .enum(['perceptual', 'relative-colorimetric', 'saturation', 'absolute-colorimetric'])
          .optional(),
        blackPointCompensation: z.boolean().optional(),
      }),
    )
    .mutation(({ input }) =>
      changeColourProfile(
        normalizeDocument(input.document),
        { mode: input.mode, profile: input.profile },
        input.action,
        input.intent,
        input.blackPointCompensation,
      ),
    ),
  /** Document fonts (missing flagged) + Find Font replace. */
  documentFonts: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        availableFamilies: z.array(z.string().max(200)).max(5000).optional(),
        replace: z.object({ from: z.string().max(200), to: z.string().max(200) }).optional(),
      }),
    )
    .mutation(({ input }) => {
      let document = normalizeDocument(input.document);
      let replaced = 0;
      if (input.replace) {
        const result = replaceFont(document, input.replace.from, input.replace.to);
        document = result.document;
        replaced = result.replaced;
      }
      return {
        document,
        replaced,
        fonts: documentFonts(document, input.availableFamilies ?? []),
      };
    }),
};
