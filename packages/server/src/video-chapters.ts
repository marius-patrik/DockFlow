import { chapterHotkeyConflicts } from '@dockflow/client/lib/chapter-hotkey-conflicts';
import { chapterHotkeys } from '@dockflow/client/lib/chapter-hotkeys';
import { chapterNavigation } from '@dockflow/client/lib/chapter-navigation';
import { chaptersToFfmetadata } from '@dockflow/client/lib/chapters-to-ffmetadata';
import { chaptersToWebVtt } from '@dockflow/client/lib/chapters-to-web-vtt';
import { editionCatalogue } from '@dockflow/client/lib/edition-catalogue';
import { exportSkipMarkers } from '@dockflow/client/lib/export-skip-markers';
import { importSkipMarkers } from '@dockflow/client/lib/import-skip-markers';
import { mapVirtualPosition } from '@dockflow/client/lib/map-virtual-position';
import { mergeSkipMarkers } from '@dockflow/client/lib/merge-skip-markers';
import { normalizeChapters } from '@dockflow/client/lib/normalize-chapters';
import { orderedTimeline } from '@dockflow/client/lib/ordered-timeline';
import { parseFfmetadataChapters } from '@dockflow/client/lib/parse-ffmetadata-chapters';
import { sceneIndex } from '@dockflow/client/lib/scene-index';
import { searchChapters } from '@dockflow/client/lib/search-chapters';
import { selectEdition } from '@dockflow/client/lib/select-edition';
import { upsertSkipMarker } from '@dockflow/client/lib/upsert-skip-marker';
import { z } from 'zod';
import { protectedProcedure } from './procedure';

const rawChapter = z.object({
  startSec: z.number().min(0).max(864000),
  endSec: z.number().min(0).max(864000).nullable().optional(),
  title: z.string().max(500).nullable().optional(),
  language: z.string().max(20).nullable().optional(),
  uid: z.string().max(100).nullable().optional(),
});
const chaptersInput = z.object({
  chapters: z.array(rawChapter).max(2000),
  durationSec: z.number().min(0).max(864000).optional(),
});
const skipMarker = z.object({
  id: z.string().max(100),
  kind: z.enum(['intro', 'recap', 'credits', 'custom']),
  startSec: z.number().min(0).max(864000),
  endSec: z.number().min(0).max(864000),
  label: z.string().max(200),
  source: z.enum(['manual', 'chapter', 'heuristic']),
});
const edition = z.object({
  id: z.string().max(100),
  label: z.string().max(200),
  ordered: z.boolean(),
  isDefault: z.boolean().optional(),
  hidden: z.boolean().optional(),
  chapters: z
    .array(
      z.object({
        startSec: z.number().min(0).max(864000),
        endSec: z.number().min(0).max(864000).nullable().optional(),
        segmentUid: z.string().max(100).nullable().optional(),
        title: z.string().max(500).nullable().optional(),
        hidden: z.boolean().optional(),
        enabled: z.boolean().optional(),
      }),
    )
    .max(2000),
});
const segments = z
  .array(
    z.object({
      uid: z.string().max(100),
      durationSec: z.number().min(0).max(864000),
      label: z.string().max(200).nullable().optional(),
    }),
  )
  .max(500);

/** Video chapters depth (parity §14): chapters/editions. Auto-MCP. */
export const videoChapterProcedures = {
  chaptersNormalize: protectedProcedure
    .input(chaptersInput)
    .query(({ input }) => normalizeChapters(input.chapters, input.durationSec ?? 0)),
  chaptersNavigation: protectedProcedure
    .input(chaptersInput.extend({ positionSec: z.number().min(0).max(864000) }))
    .query(({ input }) =>
      chapterNavigation(
        normalizeChapters(input.chapters, input.durationSec ?? 0).chapters,
        input.positionSec,
      ),
    ),
  chaptersHotkeys: protectedProcedure
    .input(z.object({ existing: z.record(z.string(), z.string()).optional() }).optional())
    .query(({ input }) => ({
      hotkeys: chapterHotkeys(),
      conflicts: chapterHotkeyConflicts(input?.existing ?? {}),
    })),
  chaptersSearch: protectedProcedure
    .input(chaptersInput.extend({ query: z.string().max(200) }))
    .query(({ input }) =>
      searchChapters(
        normalizeChapters(input.chapters, input.durationSec ?? 0).chapters,
        input.query,
      ),
    ),
  chaptersSkipUpsert: protectedProcedure
    .input(
      z.object({
        markers: z.array(skipMarker).max(500),
        marker: skipMarker,
        durationSec: z.number().min(0).max(864000).optional(),
      }),
    )
    .query(({ input }) => upsertSkipMarker(input.markers, input.marker, input.durationSec ?? 0)),
  chaptersSkipMerge: protectedProcedure
    .input(
      z.object({
        detected: z.array(skipMarker).max(500),
        manual: z.array(skipMarker).max(500),
      }),
    )
    .query(({ input }) => mergeSkipMarkers(input.detected, input.manual)),
  chaptersSkipExport: protectedProcedure
    .input(z.object({ markers: z.array(skipMarker).max(500) }))
    .query(({ input }) => exportSkipMarkers(input.markers)),
  chaptersSkipImport: protectedProcedure
    .input(
      z.object({
        json: z.string().max(200000),
        durationSec: z.number().min(0).max(864000).optional(),
      }),
    )
    .query(({ input }) => importSkipMarkers(input.json, input.durationSec ?? 0)),
  chaptersSceneIndex: protectedProcedure
    .input(
      chaptersInput.extend({
        sceneCuts: z.array(z.number().min(0).max(864000)).max(5000),
        minGapSec: z.number().min(0).max(3600).optional(),
        thumbEverySec: z.number().min(0).max(3600).optional(),
      }),
    )
    .query(({ input }) =>
      sceneIndex({
        chapters: normalizeChapters(input.chapters, input.durationSec ?? 0).chapters,
        sceneCuts: input.sceneCuts,
        durationSec: input.durationSec ?? 0,
        ...(input.minGapSec !== undefined ? { minGapSec: input.minGapSec } : {}),
        ...(input.thumbEverySec !== undefined ? { thumbEverySec: input.thumbEverySec } : {}),
      }),
    ),
  chaptersEditions: protectedProcedure
    .input(
      z.object({
        editions: z.array(edition).max(100),
        segments,
        preferredId: z.string().max(100).nullable().optional(),
        ownDurationSec: z.number().min(0).max(864000).optional(),
      }),
    )
    .query(({ input }) => ({
      catalogue: editionCatalogue(input.editions, input.segments, input.ownDurationSec ?? 0),
      selected: selectEdition(
        input.editions,
        input.segments,
        input.preferredId ?? null,
        input.ownDurationSec ?? 0,
      ),
    })),
  chaptersOrderedTimeline: protectedProcedure
    .input(
      z.object({
        edition,
        segments,
        ownDurationSec: z.number().min(0).max(864000).optional(),
        virtualSec: z.number().min(0).max(864000).optional(),
      }),
    )
    .query(({ input }) => {
      const timeline = orderedTimeline(input.edition, input.segments, input.ownDurationSec ?? 0);
      return {
        ...timeline,
        mapped:
          input.virtualSec !== undefined
            ? mapVirtualPosition(timeline.entries, input.virtualSec)
            : null,
      };
    }),
  chaptersExport: protectedProcedure.input(chaptersInput).query(({ input }) => {
    const { chapters } = normalizeChapters(input.chapters, input.durationSec ?? 0);
    return { ffmetadata: chaptersToFfmetadata(chapters), webVtt: chaptersToWebVtt(chapters) };
  }),
  chaptersImportFfmetadata: protectedProcedure
    .input(z.object({ text: z.string().max(500000) }))
    .query(({ input }) => parseFfmetadataChapters(input.text)),
};
