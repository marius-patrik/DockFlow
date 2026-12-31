import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import {
  appendJournal,
  COMPOSITE_ORDER,
  ENGINE_VERSION,
  type EngineJob,
  type JournalEntry,
  jobSummary,
  journalRecovery,
  layerBoundsReport,
  mipForZoom,
  mipLevels,
  nextRunnableJob,
  nonDestructiveAudit,
  precisionPath,
  renderChecksum,
  tileGrid,
  tileRect,
  tilesForRect,
  validateCanvasSize,
} from '@dockflow/plugin-image/functions/image-engine';
import sharp from 'sharp';
import { compositeRaw, exportImage, type ImageDocument } from './image-core';

/**
 * Slice 15 server side: core engine (§27) — tile/mip rendering from
 * the server composite of record, deterministic checksum, operation
 * journal with recovery, background save/export job queue with
 * progress + cancel, and multi-document isolation (jobs and journals
 * are keyed per document; one document's failure never blocks
 * another's). Menu (§28) and shortcut (§29) catalogues are pure data
 * in `plugins/image/functions/image-engine.ts`, projected through the router.
 */

export function engineReport(doc: ImageDocument) {
  const grid = tileGrid(doc.width, doc.height);
  const mips = mipLevels(doc.width, doc.height);
  return {
    engineVersion: ENGINE_VERSION,
    canvas: validateCanvasSize(doc.width, doc.height),
    tiles: grid,
    mipLevels: mips,
    mipBytesRgba8: mips.reduce((sum, m) => sum + m.bytesRgba8, 0),
    precision: precisionPath(doc.bitDepth ?? 8),
    compositeOrder: [...COMPOSITE_ORDER],
    nonDestructive: nonDestructiveAudit(doc.layers),
    layers: doc.layers.map((layer) => ({
      id: layer.id,
      name: layer.name,
      kind: layer.kind ?? 'raster',
      bounds: layerBoundsReport(doc, {
        x: 0,
        y: 0,
        width: doc.width,
        height: doc.height,
      }),
    })),
    colourPipeline: {
      workingSpace: doc.profile ?? 'srgb',
      colorMode: doc.colorMode ?? 'rgb',
      gammaCorrectBlending: 'available (blendChannelGamma, working gamma 2.2 default)',
      dithering: 'ordered Bayer 4×4 on depth reduction',
    },
  };
}

/** Render one tile of the composite as PNG (tile-based viewport). */
export async function renderTile(
  doc: ImageDocument,
  tx: number,
  ty: number,
): Promise<{
  rect: NonNullable<ReturnType<typeof tileRect>>;
  pngBase64: string;
  checksum: string;
}> {
  const rect = tileRect(doc.width, doc.height, tx, ty);
  if (!rect) throw new Error(`Tile ${tx},${ty} is outside the ${doc.width}×${doc.height} canvas`);
  const raw = await compositeRaw(doc);
  const png = await sharp(raw.data, {
    raw: { width: raw.width, height: raw.height, channels: 4 },
  })
    .extract({ left: rect.x, top: rect.y, width: rect.width, height: rect.height })
    .png()
    .toBuffer();
  return { rect, pngBase64: png.toString('base64'), checksum: renderChecksum(png) };
}

/** Tiles intersecting a dirty rect, with per-tile checksums so a
 * client can skip unchanged tiles. */
export async function dirtyTiles(
  doc: ImageDocument,
  rect: { x: number; y: number; width: number; height: number },
) {
  const raw = await compositeRaw(doc);
  const tiles = tilesForRect(doc.width, doc.height, rect);
  const out = [];
  for (const tile of tiles) {
    const slice = Buffer.alloc(tile.width * tile.height * 4);
    for (let row = 0; row < tile.height; row++) {
      const src = ((tile.y + row) * doc.width + tile.x) * 4;
      raw.data.copy(slice, row * tile.width * 4, src, src + tile.width * 4);
    }
    out.push({ ...tile, checksum: renderChecksum(slice) });
  }
  return { tiles: out, count: out.length };
}

/** Render a mip level (or the level for a zoom) as PNG. */
export async function renderMip(
  doc: ImageDocument,
  levelOrZoom: { level?: number | undefined; zoom?: number | undefined },
) {
  const levels = mipLevels(doc.width, doc.height);
  const mip = (
    levelOrZoom.level !== undefined
      ? levels[Math.min(Math.max(0, levelOrZoom.level), levels.length - 1)]
      : mipForZoom(doc.width, doc.height, levelOrZoom.zoom ?? 1)
  )!;
  const raw = await compositeRaw(doc);
  const png = await sharp(raw.data, {
    raw: { width: raw.width, height: raw.height, channels: 4 },
  })
    .resize(mip.width, mip.height, { kernel: 'lanczos3' })
    .png()
    .toBuffer();
  return { mip, pngBase64: png.toString('base64'), checksum: renderChecksum(png) };
}

/** Deterministic render identity: same document + operations on this
 * engine version = same checksum. */
export async function documentChecksum(doc: ImageDocument) {
  const raw = await compositeRaw(doc);
  return {
    engineVersion: ENGINE_VERSION,
    width: doc.width,
    height: doc.height,
    checksum: renderChecksum(raw.data),
    layers: doc.layers.length,
  };
}

// ------------------------------------------------------------- journal

const journals = new Map<string, JournalEntry[]>();

export function recordJournal(documentId: string, operation: string, checksum: string) {
  const next = appendJournal(journals.get(documentId) ?? [], operation, checksum);
  journals.set(documentId, next);
  return next[next.length - 1];
}

export function journalFor(documentId: string) {
  const journal = journals.get(documentId) ?? [];
  return { entries: journal, recovery: journalRecovery(journal) };
}

// ------------------------------------------------------ background jobs

const jobs: EngineJob[] = [];
const jobResults = new Map<string, { name: string; dataBase64: string }>();
let jobSeq = 0;

export function listJobs(documentId?: string) {
  const visible = documentId ? jobs.filter((j) => j.documentId === documentId) : jobs;
  return { jobs: visible.slice(-50), summary: jobSummary(jobs) };
}

export function cancelJob(id: string): EngineJob | null {
  const job = jobs.find((j) => j.id === id);
  if (!job) return null;
  if (job.status === 'queued' || job.status === 'running') {
    job.status = 'cancelled';
    job.finishedAt = new Date().toISOString();
  }
  return job;
}

export function jobResult(id: string) {
  const job = jobs.find((j) => j.id === id);
  if (!job) return null;
  return { job, result: jobResults.get(id) ?? null };
}

/**
 * Queue a background export. The queue drains one job at a time;
 * a failed/cancelled job for one document never blocks another
 * document's jobs (multi-document isolation).
 */
export function queueBackgroundExport(
  doc: ImageDocument,
  format: 'png' | 'jpeg' | 'webp' | 'tiff' | 'gif' | 'avif',
  quality = 90,
): EngineJob {
  jobSeq += 1;
  const job: EngineJob = {
    id: `job-${jobSeq}`,
    kind: 'export',
    documentId: doc.id,
    label: `Export ${doc.name} as ${format.toUpperCase()}`,
    status: 'queued',
    progress: 0,
    createdAt: new Date().toISOString(),
  };
  jobs.push(job);
  fireAndForget('drain queue in image engine', drainQueue(doc, job, format, quality));
  return job;
}

async function drainQueue(
  doc: ImageDocument,
  job: EngineJob,
  format: 'png' | 'jpeg' | 'webp' | 'tiff' | 'gif' | 'avif',
  quality: number,
) {
  // Wait until this job is the next runnable one (serial queue).
  for (;;) {
    if ((job.status as string) === 'cancelled') return;
    const next = nextRunnableJob(jobs);
    if (next?.id === job.id) break;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  job.status = 'running';
  job.progress = 0.25;
  const cancelled = () => job.status === 'cancelled';
  try {
    const { checksum } = await documentChecksum(doc);
    if (cancelled()) return;
    job.progress = 0.6;
    const buffer = await exportImage(doc, format, quality);
    if (cancelled()) return;
    jobResults.set(job.id, {
      name: `${doc.name}.${format === 'jpeg' ? 'jpg' : format}`,
      dataBase64: buffer.toString('base64'),
    });
    job.resultBytes = buffer.length;
    job.progress = 1;
    job.status = 'done';
    job.finishedAt = new Date().toISOString();
    recordJournal(doc.id, `background export ${format} (${checksum})`, checksum);
  } catch (error) {
    job.status = 'failed';
    job.error = error instanceof Error ? error.message : String(error);
    job.finishedAt = new Date().toISOString();
  }
}

/** Queue a generic background task (slice 35 generator/export jobs)
 * on the same serial queue as background exports, so progress,
 * cancel and per-document isolation behave identically. The task
 * receives a cancellation probe and a progress reporter; its JSON
 * result is stored as the job result payload. */
export function queueBackgroundTask(
  doc: ImageDocument,
  label: string,
  run: (control: {
    cancelled: () => boolean;
    progress: (value: number) => void;
  }) => Promise<unknown>,
): EngineJob {
  jobSeq += 1;
  const job: EngineJob = {
    id: `job-${jobSeq}`,
    kind: 'export',
    documentId: doc.id,
    label,
    status: 'queued',
    progress: 0,
    createdAt: new Date().toISOString(),
  };
  jobs.push(job);
  fireAndForget(
    'queue background task in image engine',
    (async () => {
      for (;;) {
        if ((job.status as string) === 'cancelled') return;
        const next = nextRunnableJob(jobs);
        if (next?.id === job.id) break;
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      job.status = 'running';
      const isCancelled = () => job.status === 'cancelled';
      try {
        const result = await run({
          cancelled: isCancelled,
          progress: (value) => {
            job.progress = Math.min(1, Math.max(0, value));
          },
        });
        if (isCancelled()) return;
        const payload = JSON.stringify(result ?? null);
        jobResults.set(job.id, {
          name: `${label}.json`,
          dataBase64: Buffer.from(payload).toString('base64'),
        });
        job.resultBytes = payload.length;
        job.progress = 1;
        job.status = 'done';
        job.finishedAt = new Date().toISOString();
      } catch (error) {
        if (isCancelled()) return;
        job.status = 'failed';
        job.error = error instanceof Error ? error.message : String(error);
        job.finishedAt = new Date().toISOString();
      }
    })(),
  );
  return job;
}
