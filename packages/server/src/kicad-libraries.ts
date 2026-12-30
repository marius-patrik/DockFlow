/**
 * Libraries + Content Manager procedures (slice 17, §11): library
 * tables, unified catalogue search, PCM repositories, legacy
 * migration. Auto-projected as `kicad.libraries.*` MCP tools.
 * Repository/library URL fetches go through the shared SSRF-guarded
 * upstream fetch with a size cap.
 */

import { applyPcmPlan } from '@dockflow/client/lib/kicad/apply-pcm-plan';
import { buildCatalogue } from '@dockflow/client/lib/kicad/build-catalogue';
import { checkLibraryIntegrity } from '@dockflow/client/lib/kicad/check-library-integrity';
import { checkPcmUpdates } from '@dockflow/client/lib/kicad/check-pcm-updates';
import { embeddedLibraryCopy } from '@dockflow/client/lib/kicad/embedded-library-copy';
import { builtinEditableFootprints } from '@dockflow/client/lib/kicad/footprint-editor';
import { libraryEntryFromSource } from '@dockflow/client/lib/kicad/library-entry-from-source';
import {
  type InstalledPackage,
  type LibraryTableEntry,
  migrateLegacyFootprintLibrary,
  migrateLegacySymbolLibrary,
  type PcmPackage,
  type UsageState,
} from '@dockflow/client/lib/kicad/library-manager';
import { officialLibraryIndex } from '@dockflow/client/lib/kicad/official-library-index';
import { parseLibraryTable } from '@dockflow/client/lib/kicad/parse-library-table';
import { parsePcmRepository } from '@dockflow/client/lib/kicad/parse-pcm-repository';
import { parseSymbolLibraryText } from '@dockflow/client/lib/kicad/parse-symbol-library-text';
import { planPcmOperation } from '@dockflow/client/lib/kicad/plan-pcm-operation';
import { recordRecent } from '@dockflow/client/lib/kicad/record-recent';
import { removeLibraryEntry } from '@dockflow/client/lib/kicad/remove-library-entry';
import { resolveLibraryTables } from '@dockflow/client/lib/kicad/resolve-library-tables';
import { searchCatalogue } from '@dockflow/client/lib/kicad/search-catalogue';
import { serializeLibraryTable } from '@dockflow/client/lib/kicad/serialize-library-table';
import { builtinEditableSymbols } from '@dockflow/client/lib/kicad/symbol-editor';
import { toggleFavourite } from '@dockflow/client/lib/kicad/toggle-favourite';
import { upsertLibraryEntry } from '@dockflow/client/lib/kicad/upsert-library-entry';
import { z } from 'zod';
import { fetchUpstream } from './fetch-upstream';
import { protectedProcedure, t } from './procedure';

const kind = z.enum(['symbol', 'footprint']);
const scope = z.enum(['global', 'project']);
const entryInput = z.object({
  nickname: z.string().max(128),
  uri: z.string().max(2048),
  type: z.string().max(64).default('KiCad'),
  options: z.string().max(512).default(''),
  description: z.string().max(512).default(''),
  visible: z.boolean().default(true),
  kind,
  scope,
});
const usageInput = z
  .object({
    favourites: z.array(z.string().max(256)).max(1000).default([]),
    recent: z
      .array(z.object({ libId: z.string().max(256), at: z.number() }))
      .max(50)
      .default([]),
  })
  .default({ favourites: [], recent: [] });
const pcmVersion = z.object({
  version: z.string().max(64),
  kicadVersion: z.string().max(32).default(''),
  downloadUrl: z.string().max(2048).default(''),
  sha256: z.string().max(128).default(''),
  downloadSize: z.number().min(0).default(0),
});
const pcmPackage = z.object({
  identifier: z.string().max(256),
  name: z.string().max(256),
  description: z.string().max(2048).default(''),
  type: z.enum(['symbol', 'footprint', '3d', 'plugin', 'fabrication']),
  author: z.string().max(256).default(''),
  licence: z.string().max(128).default(''),
  tags: z.array(z.string().max(64)).max(64).default([]),
  versions: z.array(pcmVersion).max(128),
});
const installedInput = z
  .array(
    z.object({
      identifier: z.string().max(256),
      version: z.string().max(64),
      type: z.enum(['symbol', 'footprint', '3d', 'plugin', 'fabrication']),
      installedAt: z.number().default(0),
    }),
  )
  .max(512)
  .default([]);
const tableText = z.string().max(1_048_576);

const catalogue = (usage: UsageState) =>
  buildCatalogue(builtinEditableSymbols(), builtinEditableFootprints(), usage);

export const kicadLibrariesRouter = t.router({
  officialIndex: protectedProcedure.query(() => officialLibraryIndex()),
  catalogue: protectedProcedure
    .input(z.object({ usage: usageInput }))
    .query(({ input }) => catalogue(input.usage)),
  search: protectedProcedure
    .input(
      z.object({
        query: z.string().max(256).default(''),
        usage: usageInput,
        kind: kind.optional(),
        library: z.string().max(128).optional(),
        fields: z.record(z.string().max(64), z.string().max(256)).optional(),
        hasDatasheet: z.boolean().optional(),
        hasModel3d: z.boolean().optional(),
        favouritesOnly: z.boolean().optional(),
      }),
    )
    .query(({ input }) =>
      searchCatalogue(catalogue(input.usage), input.query, {
        kind: input.kind,
        library: input.library,
        fields: input.fields,
        hasDatasheet: input.hasDatasheet,
        hasModel3d: input.hasModel3d,
        favouritesOnly: input.favouritesOnly,
      }),
    ),
  toggleFavourite: protectedProcedure
    .input(z.object({ usage: usageInput, libId: z.string().max(256) }))
    .mutation(({ input }) => toggleFavourite(input.usage, input.libId)),
  recordRecent: protectedProcedure
    .input(z.object({ usage: usageInput, libId: z.string().max(256), at: z.number() }))
    .mutation(({ input }) => recordRecent(input.usage, input.libId, input.at)),
  parseTable: protectedProcedure
    .input(z.object({ text: tableText, kind, scope }))
    .mutation(({ input }) => parseLibraryTable(input.text, input.kind, input.scope)),
  serializeTable: protectedProcedure
    .input(z.object({ entries: z.array(entryInput).max(1024), kind }))
    .mutation(({ input }) => ({
      text: serializeLibraryTable(input.entries as LibraryTableEntry[], input.kind),
    })),
  resolveTables: protectedProcedure
    .input(
      z.object({
        global: z.array(entryInput).max(1024),
        project: z.array(entryInput).max(1024),
      }),
    )
    .query(({ input }) =>
      resolveLibraryTables(
        input.global as LibraryTableEntry[],
        input.project as LibraryTableEntry[],
      ),
    ),
  upsertEntry: protectedProcedure
    .input(z.object({ entries: z.array(entryInput).max(1024), entry: entryInput }))
    .mutation(({ input }) =>
      upsertLibraryEntry(input.entries as LibraryTableEntry[], input.entry as LibraryTableEntry),
    ),
  removeEntry: protectedProcedure
    .input(
      z.object({
        entries: z.array(entryInput).max(1024),
        kind,
        scope,
        nickname: z.string().max(128),
      }),
    )
    .mutation(({ input }) =>
      removeLibraryEntry(
        input.entries as LibraryTableEntry[],
        input.kind,
        input.scope,
        input.nickname,
      ),
    ),
  addFromSource: protectedProcedure
    .input(
      z.object({
        source: z.enum(['file', 'directory', 'url', 'git']),
        uri: z.string().max(2048),
        kind,
        scope,
        nickname: z.string().max(128).optional(),
      }),
    )
    .mutation(({ input }) => libraryEntryFromSource(input)),
  integrity: protectedProcedure
    .input(
      z.object({
        entries: z.array(entryInput).max(1024),
        availableUris: z.array(z.string().max(2048)).max(4096).optional(),
      }),
    )
    .query(({ input }) =>
      checkLibraryIntegrity(input.entries as LibraryTableEntry[], input.availableUris),
    ),
  parseRepository: protectedProcedure
    .input(z.object({ text: z.string().max(4_194_304) }))
    .mutation(({ input }) => parsePcmRepository(input.text)),
  fetchRepository: protectedProcedure
    .input(z.object({ url: z.string().url().max(2048) }))
    .mutation(async ({ input }) => {
      const response = await fetchUpstream(input.url, { maxBytes: 4 * 1024 * 1024 });
      if (response.status !== 200) throw new Error(`Repository fetch failed: ${response.status}`);
      return parsePcmRepository(new TextDecoder().decode(response.body));
    }),
  fetchSymbolLibrary: protectedProcedure
    .input(z.object({ url: z.string().url().max(2048) }))
    .mutation(async ({ input }) => {
      const response = await fetchUpstream(input.url, { maxBytes: 8 * 1024 * 1024 });
      if (response.status !== 200) throw new Error(`Library fetch failed: ${response.status}`);
      const parsed = parseSymbolLibraryText(new TextDecoder().decode(response.body));
      return {
        symbols: parsed.symbols.map((symbol) => ({
          libId: symbol.libId,
          name: symbol.name,
          description: symbol.description,
          footprint: symbol.footprint,
          pinCount: symbol.pins.length,
        })),
      };
    }),
  planPackage: protectedProcedure
    .input(
      z.object({
        installed: installedInput,
        pkg: pcmPackage,
        version: z.string().max(64).optional(),
        remove: z.boolean().optional(),
        kicadVersion: z.string().max(32).optional(),
      }),
    )
    .query(({ input }) =>
      planPcmOperation(input.installed as InstalledPackage[], input.pkg as PcmPackage, input),
    ),
  applyPackage: protectedProcedure
    .input(
      z.object({
        installed: installedInput,
        pkg: pcmPackage,
        version: z.string().max(64).optional(),
        remove: z.boolean().optional(),
        kicadVersion: z.string().max(32).optional(),
        now: z.number(),
      }),
    )
    .mutation(({ input }) => {
      const plan = planPcmOperation(
        input.installed as InstalledPackage[],
        input.pkg as PcmPackage,
        input,
      );
      return {
        plan,
        installed: applyPcmPlan(
          input.installed as InstalledPackage[],
          input.pkg as PcmPackage,
          plan,
          input.now,
        ),
      };
    }),
  checkUpdates: protectedProcedure
    .input(
      z.object({
        installed: installedInput,
        packages: z.array(pcmPackage).max(1024),
        kicadVersion: z.string().max(32).optional(),
      }),
    )
    .query(({ input }) =>
      checkPcmUpdates(
        input.installed as InstalledPackage[],
        input.packages as PcmPackage[],
        input.kicadVersion,
      ),
    ),
  migrateLegacy: protectedProcedure
    .input(z.object({ text: z.string().max(8_388_608), format: z.enum(['lib', 'mod']) }))
    .mutation(({ input }) =>
      input.format === 'lib'
        ? migrateLegacySymbolLibrary(input.text)
        : migrateLegacyFootprintLibrary(input.text),
    ),
  embed: protectedProcedure
    .input(z.object({ libIds: z.array(z.string().max(256)).max(1024), usage: usageInput }))
    .query(({ input }) => embeddedLibraryCopy(catalogue(input.usage), input.libIds)),
});
