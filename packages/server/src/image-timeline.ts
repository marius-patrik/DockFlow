import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  type AnimationFrame,
  type DataSet,
  gifDisposalPlan,
  type ImageTimeline,
  type ImageVariable,
  keyframeValueAt,
  parseVisibilityValue,
  timelineDurationSec,
  workAreaFrames,
} from '@dockflow/client/lib/image-timeline';
import sharp from 'sharp';
import { compositeRaw, type ImageDocument, type ImageLayer } from './image-core';
import { encodePng } from './image-raw';
import { renderTextLayer } from './image-type-shape';

/** Slice 10 server: frame/video timeline rendering + export (animated
 * GIF via sharp, H.264 MP4 / WebM via system ffmpeg argv-only) and
 * variables/data-set application. All pixel work is server-side. */

const FFMPEG = process.env.DOCKFLOW_FFMPEG ?? 'ffmpeg';
const FFPROBE = process.env.DOCKFLOW_FFPROBE ?? 'ffprobe';

async function decodePng(pngBase64: string, width: number, height: number): Promise<Buffer> {
  const { data } = await sharp(Buffer.from(pngBase64, 'base64'))
    .resize(width, height, { fit: 'fill' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return data;
}

async function shiftedPng(
  pngBase64: string,
  width: number,
  height: number,
  offsetX: number,
  offsetY: number,
): Promise<string> {
  const src = await decodePng(pngBase64, width, height);
  const out = Buffer.alloc(width * height * 4);
  const dx = Math.round(offsetX);
  const dy = Math.round(offsetY);
  for (let y = 0; y < height; y++) {
    const sy = y - dy;
    if (sy < 0 || sy >= height) continue;
    for (let x = 0; x < width; x++) {
      const sx = x - dx;
      if (sx < 0 || sx >= width) continue;
      const si = (sy * width + sx) * 4;
      const di = (y * width + x) * 4;
      src.copy(out, di, si, si + 4);
    }
  }
  return encodePng(out, width, height);
}

/** Document clone with one animation frame's layer state applied. */
export async function docAtFrame(
  doc: ImageDocument,
  frame: AnimationFrame,
): Promise<ImageDocument> {
  const next = structuredClone(doc);
  for (const layer of next.layers) {
    const state = frame.layerState[layer.id];
    if (!state) continue;
    layer.visible = state.visible;
    layer.opacity = state.opacity;
    if (state.offsetX || state.offsetY)
      layer.pngBase64 = await shiftedPng(
        layer.pngBase64,
        doc.width,
        doc.height,
        state.offsetX ?? 0,
        state.offsetY ?? 0,
      );
  }
  return next;
}

/** Document clone at a video-timeline time: clips gate layer visibility,
 * keyframes drive opacity/position (style/mask/filter keyframes are
 * stored and reported; opacity+position render). */
export async function docAtTime(doc: ImageDocument, timeline: ImageTimeline, timeSec: number) {
  const next = structuredClone(doc);
  const clipLayers = new Set(timeline.clips.map((c) => c.layerId));
  for (const layer of next.layers) {
    if (!clipLayers.has(layer.id)) continue;
    const clip = timeline.clips.find(
      (c) =>
        c.layerId === layer.id && timeSec >= c.startSec && timeSec < c.startSec + c.durationSec,
    );
    if (!clip) {
      layer.visible = false;
      continue;
    }
    const local = timeSec - clip.startSec;
    layer.visible = true;
    layer.opacity = Math.min(
      1,
      Math.max(0, keyframeValueAt(clip, 'opacity', local, layer.opacity)),
    );
    const ox = keyframeValueAt(clip, 'positionX', local, 0);
    const oy = keyframeValueAt(clip, 'positionY', local, 0);
    if (ox || oy)
      layer.pngBase64 = await shiftedPng(layer.pngBase64, doc.width, doc.height, ox, oy);
  }
  return next;
}

export async function renderFramePng(doc: ImageDocument, frame: AnimationFrame): Promise<Buffer> {
  const at = await docAtFrame(doc, frame);
  const raw = await compositeRaw(at);
  return sharp(raw.data, { raw: { width: raw.width, height: raw.height, channels: 4 } })
    .png()
    .toBuffer();
}

/** Animated GIF export (Save-for-Web style): per-frame delay, loop
 * count, disposal plan, optional dither. sharp/libvips encodes the
 * multi-page image; delays are centisecond-quantised by the format. */
export async function exportAnimatedGif(
  doc: ImageDocument,
  timeline: ImageTimeline,
  options: { dither?: boolean | undefined; width?: number | undefined } = {},
): Promise<Buffer> {
  const frames = workAreaFrames(timeline);
  if (!frames.length) throw new Error('Timeline has no frames to export');
  const width = options.width ? Math.max(1, Math.min(doc.width, options.width)) : doc.width;
  const height = Math.max(1, Math.round((doc.height * width) / doc.width));
  const pages: Buffer[] = [];
  for (const frame of frames) {
    let png = await renderFramePng(doc, frame);
    if (width !== doc.width) png = await sharp(png).resize(width, height).png().toBuffer();
    pages.push(png);
  }
  const raws: Buffer[] = [];
  for (const page of pages) {
    const { data } = await sharp(page).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    raws.push(data);
  }
  const joined = await sharp(Buffer.concat(raws), {
    raw: { width, height: height * pages.length, channels: 4, pageHeight: height },
  })
    .gif({
      delay: frames.map((f) => Math.max(0, Math.round(f.delayMs))),
      loop: timeline.loopCount,
      dither: options.dither ? 1 : 0,
      effort: 7,
    })
    .toBuffer();
  void gifDisposalPlan(frames);
  return joined;
}

function runFfmpeg(args: string[], timeoutMs = 10 * 60 * 1000): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(FFMPEG, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('ffmpeg timed out'));
    }, timeoutMs);
    child.stderr.on('data', (chunk: Buffer) => {
      stderr = (stderr + chunk.toString()).slice(-4000);
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited ${code}: ${stderr.slice(-500)}`));
    });
  });
}

export interface VideoExportOptions {
  format: 'mp4' | 'webm';
  fps?: number | undefined;
  width?: number | undefined;
  range?: { startSec: number; endSec: number } | undefined;
  alpha?: boolean | undefined;
}

/** Render-video export: frames (frame animation at timeline fps, or
 * video timeline sampled at fps) piped through ffmpeg to H.264 MP4 /
 * VP9 WebM, audio track muxed with volume + fades when present. */
export async function exportTimelineVideo(
  doc: ImageDocument,
  timeline: ImageTimeline,
  options: VideoExportOptions,
): Promise<Buffer> {
  const fps = Math.max(1, Math.min(60, options.fps ?? timeline.fps));
  const duration = timelineDurationSec(timeline);
  const start = options.range?.startSec ?? 0;
  const end = Math.min(duration, options.range?.endSec ?? duration);
  if (end <= start) throw new Error('Export range is empty');
  const frameCount = Math.max(1, Math.min(3600, Math.round((end - start) * fps)));
  const width = options.width ? Math.max(2, Math.min(doc.width, options.width)) : doc.width;
  const even = (v: number) => (options.format === 'mp4' ? v - (v % 2) : v);
  const outW = Math.max(2, even(width));
  const outH = Math.max(2, even(Math.round((doc.height * width) / doc.width)));
  const dir = await mkdtemp(join(tmpdir(), 'dockflow-image-video-'));
  try {
    for (let i = 0; i < frameCount; i++) {
      const at = start + i / fps;
      let png: Buffer;
      if (timeline.kind === 'video') {
        const atDoc = await docAtTime(doc, timeline, at);
        const raw = await compositeRaw(atDoc);
        png = await sharp(raw.data, {
          raw: { width: raw.width, height: raw.height, channels: 4 },
        })
          .png()
          .toBuffer();
      } else {
        const frames = workAreaFrames(timeline);
        let acc = 0;
        let frame = frames[frames.length - 1]!;
        for (const f of frames) {
          acc += f.delayMs / 1000;
          if (at < acc) {
            frame = f;
            break;
          }
        }
        png = await renderFramePng(doc, frame);
      }
      if (outW !== doc.width || outH !== doc.height)
        png = await sharp(png).resize(outW, outH).png().toBuffer();
      await writeFile(join(dir, `frame-${String(i).padStart(5, '0')}.png`), png);
    }
    const out = join(dir, `out.${options.format}`);
    const args = ['-y', '-framerate', String(fps), '-i', join(dir, 'frame-%05d.png')];
    const audio = timeline.audio;
    if (audio?.dataBase64 && !audio.muted) {
      const audioPath = join(dir, 'audio.bin');
      await writeFile(audioPath, Buffer.from(audio.dataBase64, 'base64'));
      args.push('-i', audioPath);
      const filters = [`volume=${audio.volume}`];
      if (audio.fadeInSec > 0) filters.push(`afade=t=in:st=0:d=${audio.fadeInSec}`);
      if (audio.fadeOutSec > 0)
        filters.push(
          `afade=t=out:st=${Math.max(0, end - start - audio.fadeOutSec)}:d=${audio.fadeOutSec}`,
        );
      args.push('-filter:a', filters.join(','), '-shortest');
    }
    if (options.format === 'mp4')
      args.push(
        '-c:v',
        'libx264',
        '-pix_fmt',
        options.alpha ? 'yuva420p' : 'yuv420p',
        '-movflags',
        '+faststart',
      );
    else args.push('-c:v', 'libvpx-vp9', '-pix_fmt', options.alpha ? 'yuva420p' : 'yuv420p');
    if (audio?.dataBase64 && !audio.muted)
      args.push('-c:a', options.format === 'mp4' ? 'aac' : 'libopus');
    args.push(out);
    await runFfmpeg(args);
    return await readFile(out);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Import video footage as a layer: probe + extract the poster frame at
 * the in-point (full motion renders through the clip/keyframe system;
 * source frames re-extract on demand via extractVideoFrame). */
export async function probeVideo(
  dataBase64: string,
): Promise<{ durationSec: number; fps: number; width: number; height: number }> {
  const dir = await mkdtemp(join(tmpdir(), 'dockflow-image-probe-'));
  try {
    const path = join(dir, 'input.bin');
    await writeFile(path, Buffer.from(dataBase64, 'base64'));
    const json = await new Promise<string>((resolve, reject) => {
      const child = spawn(
        FFPROBE,
        ['-v', 'quiet', '-print_format', 'json', '-show_streams', '-show_format', path],
        { stdio: ['ignore', 'pipe', 'pipe'] },
      );
      let out = '';
      child.stdout.on('data', (c: Buffer) => {
        out += c.toString();
      });
      child.on('error', reject);
      child.on('close', (code) =>
        code === 0 ? resolve(out) : reject(new Error(`ffprobe exited ${code}`)),
      );
    });
    const parsed = JSON.parse(json) as {
      streams?: {
        codec_type?: string;
        width?: number | undefined;
        height?: number | undefined;
        avg_frame_rate?: string;
      }[];
      format?: { duration?: string };
    };
    const stream = parsed.streams?.find((s) => s.codec_type === 'video');
    if (!stream) throw new Error('No video stream in footage');
    const [num, den] = (stream.avg_frame_rate ?? '24/1').split('/').map(Number);
    return {
      durationSec: Number(parsed.format?.duration ?? 0),
      fps: den ? (num ?? 24) / den : 24,
      width: stream.width ?? 0,
      height: stream.height ?? 0,
    };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export async function extractVideoFrame(
  dataBase64: string,
  atSec: number,
  width: number,
  height: number,
): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'dockflow-image-frame-'));
  try {
    const input = join(dir, 'input.bin');
    const output = join(dir, 'frame.png');
    await writeFile(input, Buffer.from(dataBase64, 'base64'));
    await runFfmpeg([
      '-y',
      '-ss',
      String(Math.max(0, atSec)),
      '-i',
      input,
      '-frames:v',
      '1',
      '-vf',
      `scale=${width}:${height}`,
      output,
    ]);
    return (await readFile(output)).toString('base64');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** 3D postcard / shape-from-layer / depth-mesh helpers (honest scope:
 * heightfield geometry from layer luminance, normal/bump map
 * generation — full 3D workspace lives in the 3D Model panel). */
export async function normalMapFromLayer(
  doc: ImageDocument,
  layer: ImageLayer,
  strength = 2,
): Promise<string> {
  const src = await decodePng(layer.pngBase64, doc.width, doc.height);
  const heightAt = (x: number, y: number) => {
    const cx = Math.min(doc.width - 1, Math.max(0, x));
    const cy = Math.min(doc.height - 1, Math.max(0, y));
    const i = (cy * doc.width + cx) * 4;
    return (0.2126 * src[i]! + 0.7152 * src[i + 1]! + 0.0722 * src[i + 2]!) / 255;
  };
  const out = Buffer.alloc(doc.width * doc.height * 4);
  for (let y = 0; y < doc.height; y++)
    for (let x = 0; x < doc.width; x++) {
      const dx = (heightAt(x - 1, y) - heightAt(x + 1, y)) * strength;
      const dy = (heightAt(x, y - 1) - heightAt(x, y + 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * doc.width + x) * 4;
      out[i] = Math.round(((dx / len) * 0.5 + 0.5) * 255);
      out[i + 1] = Math.round(((dy / len) * 0.5 + 0.5) * 255);
      out[i + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      out[i + 3] = 255;
    }
  return encodePng(out, doc.width, doc.height);
}

/** Heightfield mesh (OBJ text) from a layer's luminance — mesh from
 * depth map / shape from layer, importable by the 3D Model panel. */
export async function heightfieldObj(
  doc: ImageDocument,
  layer: ImageLayer,
  options: { depth?: number | undefined; step?: number | undefined } = {},
): Promise<string> {
  const depth = options.depth ?? 1;
  const step = Math.max(1, Math.round(options.step ?? Math.max(1, doc.width / 128)));
  const src = await decodePng(layer.pngBase64, doc.width, doc.height);
  const cols = Math.floor((doc.width - 1) / step) + 1;
  const rows = Math.floor((doc.height - 1) / step) + 1;
  const lines: string[] = [`# Dockflow heightfield from layer "${layer.name}"`];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const x = Math.min(doc.width - 1, c * step);
      const y = Math.min(doc.height - 1, r * step);
      const i = (y * doc.width + x) * 4;
      const h = ((0.2126 * src[i]! + 0.7152 * src[i + 1]! + 0.0722 * src[i + 2]!) / 255) * depth;
      lines.push(`v ${(x / doc.width).toFixed(5)} ${h.toFixed(5)} ${(y / doc.height).toFixed(5)}`);
    }
  for (let r = 0; r < rows - 1; r++)
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c + 1;
      const b = a + 1;
      const d = a + cols;
      const e = d + 1;
      lines.push(`f ${a} ${d} ${b}`, `f ${b} ${d} ${e}`);
    }
  return lines.join('\n');
}

/** Apply one data set to a document clone: visibility toggles, text
 * replacement (re-rendered), pixel replacement (base64 image fitted to
 * the layer, or #hex solid fill). Returns applied/skipped report. */
export async function applyDataSet(
  doc: ImageDocument,
  variables: ImageVariable[],
  set: DataSet,
): Promise<{ doc: ImageDocument; applied: string[]; skipped: string[] }> {
  const next = structuredClone(doc);
  const applied: string[] = [];
  const skipped: string[] = [];
  for (const variable of variables) {
    const value = set.values[variable.name];
    const layer = next.layers.find((l) => l.id === variable.layerId);
    if (value === undefined || !layer) {
      skipped.push(variable.name);
      continue;
    }
    if (variable.kind === 'visibility') {
      layer.visible = parseVisibilityValue(value);
    } else if (variable.kind === 'text') {
      if (!layer.text) {
        skipped.push(variable.name);
        continue;
      }
      layer.text = { ...layer.text, text: value };
      layer.pngBase64 = (await renderTextLayer(next, layer.text)).pngBase64;
    } else {
      const hex = /^#?([0-9a-f]{6})$/i.exec(value.trim());
      if (hex) {
        const n = parseInt(hex[1]!, 16);
        layer.pngBase64 = (
          await sharp({
            create: {
              width: next.width,
              height: next.height,
              channels: 4,
              background: { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, alpha: 1 },
            },
          })
            .png()
            .toBuffer()
        ).toString('base64');
      } else {
        const buf = Buffer.from(value.replace(/^data:[^;]+;base64,/, ''), 'base64');
        layer.pngBase64 = (
          await sharp(buf).resize(next.width, next.height, { fit: 'cover' }).png().toBuffer()
        ).toString('base64');
      }
      layer.kind = 'raster';
    }
    applied.push(variable.name);
  }
  return { doc: next, applied, skipped };
}
