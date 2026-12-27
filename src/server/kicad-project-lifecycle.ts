/**
 * KiCad project lifecycle procedures (slice 21, parity §1). Every
 * procedure auto-projects as an MCP tool, so agents plan saves,
 * autosaves, migrations and snapshots through the same engine as
 * the panel. Pure planning: callers own the actual file writes.
 */
import { z } from 'zod';
import {
  autosaveDue,
  autosavePath,
  changeLogFromRuns,
  embeddedFiles,
  externalChangeState,
  hashProjectText,
  lockFilePath,
  lockPresence,
  makeSnapshot,
  mergePathVariables,
  normalizeAutosavePolicy,
  openModeFor,
  planBackup,
  planLegacyMigration,
  planNewProject,
  planSaveAll,
  planSaveAs,
  planSnapshotRestore,
  projectNotes,
  recoveryOffers,
  revisionDiff,
  saveCopyPath,
} from '../lib/kicad/project-lifecycle';
import { protectedProcedure, t } from './procedure';

const fileText = z.object({ path: z.string().max(2000), text: z.string().max(16_000_000) });
const files = z.array(fileText).max(1000);
const documentInput = z.object({
  path: z.string().max(2000),
  kind: z.enum([
    'project',
    'project-local',
    'schematic',
    'board',
    'symbol-library',
    'footprint',
    'design-rules',
    'worksheet',
    'output',
    'notes',
    'other',
  ]),
  dirty: z.boolean(),
  readOnly: z.boolean().optional(),
  savedHash: z.string().max(64).optional(),
  currentHash: z.string().max(64).optional(),
  lastAutosaveAt: z.number().optional(),
  lastEditAt: z.number().optional(),
});

export const kicadProjectLifecycleRouter = t.router({
  planNew: protectedProcedure
    .input(
      z.object({
        name: z.string().max(200),
        location: z.string().max(2000).default(''),
        templateId: z.string().max(100).optional(),
        existingPaths: z.array(z.string().max(2000)).max(10000).default([]),
      }),
    )
    .mutation(({ input }) => planNewProject(input)),
  hash: protectedProcedure
    .input(z.object({ text: z.string().max(16_000_000) }))
    .mutation(({ input }) => ({ hash: hashProjectText(input.text) })),
  planSaveAll: protectedProcedure
    .input(z.object({ documents: z.array(documentInput).max(1000) }))
    .mutation(({ input }) => planSaveAll(input.documents)),
  planSaveAs: protectedProcedure
    .input(
      z.object({
        files,
        oldName: z.string().min(1).max(200),
        newName: z.string().min(1).max(200),
        newLocation: z.string().max(2000).default(''),
      }),
    )
    .mutation(({ input }) =>
      planSaveAs(input.files, input.oldName, input.newName, input.newLocation),
    ),
  saveCopyPath: protectedProcedure
    .input(
      z.object({
        path: z.string().max(2000),
        existingPaths: z.array(z.string().max(2000)).max(10000).default([]),
      }),
    )
    .mutation(({ input }) => ({ path: saveCopyPath(input.path, input.existingPaths) })),
  autosave: protectedProcedure
    .input(
      z.object({
        policy: z.unknown().optional(),
        documents: z.array(documentInput).max(1000),
        now: z.number().optional(),
      }),
    )
    .mutation(({ input }) => {
      const policy = normalizeAutosavePolicy(input.policy);
      const due = autosaveDue(policy, input.documents, input.now ?? Date.now());
      return { policy, due: due.map((path) => ({ path, autosavePath: autosavePath(path) })) };
    }),
  planBackup: protectedProcedure
    .input(
      z.object({
        path: z.string().max(2000),
        existingBackups: z.array(z.string().max(2000)).max(1000).default([]),
        keep: z.number().int().min(0).max(100).default(5),
        now: z.number().optional(),
      }),
    )
    .mutation(({ input }) =>
      planBackup(
        input.path,
        input.existingBackups,
        input.keep,
        new Date(input.now ?? Date.now()),
      ),
    ),
  recovery: protectedProcedure
    .input(
      z.object({
        documents: z
          .array(
            z.object({
              path: z.string().max(2000),
              savedAt: z.number().optional(),
              autosaveAt: z.number().optional(),
              autosaveHash: z.string().max(64).optional(),
              savedHash: z.string().max(64).optional(),
            }),
          )
          .max(1000),
      }),
    )
    .mutation(({ input }) => ({ offers: recoveryOffers(input.documents) })),
  externalChange: protectedProcedure
    .input(z.object({ document: documentInput, diskText: z.string().max(16_000_000).nullable() }))
    .mutation(({ input }) => externalChangeState(input.document, input.diskText)),
  openMode: protectedProcedure
    .input(z.object({ path: z.string().max(2000), workspaceRoot: z.string().max(2000).default('') }))
    .mutation(({ input }) => ({ mode: openModeFor(input.path, input.workspaceRoot) })),
  legacyMigration: protectedProcedure
    .input(z.object({ files }))
    .mutation(({ input }) => planLegacyMigration(input.files)),
  pathVariables: protectedProcedure
    .input(
      z.object({
        global: z.record(z.string(), z.string()).default({}),
        project: z.record(z.string(), z.string()).default({}),
      }),
    )
    .mutation(({ input }) => mergePathVariables(input.global, input.project)),
  embedded: protectedProcedure
    .input(z.object({ files }))
    .mutation(({ input }) => embeddedFiles(input.files)),
  notes: protectedProcedure
    .input(z.object({ files }))
    .mutation(({ input }) => ({ notes: projectNotes(input.files) })),
  snapshot: protectedProcedure
    .input(z.object({ files, label: z.string().max(200).default(''), now: z.number().optional() }))
    .mutation(({ input }) => makeSnapshot(input.files, input.label, input.now ?? Date.now())),
  snapshotRestore: protectedProcedure
    .input(
      z.object({
        snapshot: z.object({
          id: z.string().max(64),
          label: z.string().max(200),
          createdAt: z.number(),
          files: z
            .array(
              z.object({
                path: z.string().max(2000),
                hash: z.string().max(64),
                bytes: z.number(),
              }),
            )
            .max(1000),
        }),
        current: files,
      }),
    )
    .mutation(({ input }) => planSnapshotRestore(input.snapshot, input.current)),
  lock: protectedProcedure
    .input(
      z.object({
        path: z.string().max(2000),
        lockText: z.string().max(10000).nullable().default(null),
        self: z.string().max(200).default(''),
        now: z.number().optional(),
      }),
    )
    .mutation(({ input }) => ({
      lockPath: lockFilePath(input.path),
      presence: lockPresence(input.path, input.lockText, input.self, input.now ?? Date.now()),
    })),
  revisionDiff: protectedProcedure
    .input(
      z.object({
        path: z.string().max(2000),
        beforeText: z.string().max(16_000_000),
        afterText: z.string().max(16_000_000),
      }),
    )
    .mutation(({ input }) => revisionDiff(input.path, input.beforeText, input.afterText)),
  changeLog: protectedProcedure
    .input(
      z.object({
        projectName: z.string().max(200),
        runs: z
          .array(
            z.object({
              at: z.number(),
              kind: z.enum(['annotation', 'erc', 'drc']),
              errors: z.number().int().min(0),
              warnings: z.number().int().min(0),
              note: z.string().max(500).optional(),
            }),
          )
          .max(10000),
      }),
    )
    .mutation(({ input }) => ({ markdown: changeLogFromRuns(input.projectName, input.runs) })),
});
