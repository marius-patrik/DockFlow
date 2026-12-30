import { createHash, randomBytes } from 'node:crypto';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  type CollaborationState,
  emptyCollaborationState,
  normalizeCollaborationState,
  type StockAsset,
} from '@dockflow/plugin-image/functions/image-collaboration';
import sharp from 'sharp';
import type { ImageDocument } from './image-core';

/**
 * Slice 13 server side: collaboration/cloud state (§24) persisted beside
 * the per-account document store as `data/image-collab/<documentId>.json`
 * (one record per shared document, keyed by the document's UUID so
 * shared-with-me lookup is a directory scan), cloud version snapshots
 * under `data/image-collab/versions/<documentId>/<versionId>.json`, and
 * procedural rendering of the local stock catalogue (watermark preview
 * until licensed). Share-link tokens are generated here, returned once,
 * and stored only as SHA-256 hashes.
 */

const root = join(process.cwd(), 'data', 'image-collab');
const safeId = (id: string) => id.replace(/[^\w-]/g, '');
const stateFileFor = (documentId: string) => join(root, `${safeId(documentId)}.json`);
const versionDirFor = (documentId: string) => join(root, 'versions', safeId(documentId));
const versionFileFor = (documentId: string, versionId: string) =>
  join(versionDirFor(documentId), `${safeId(versionId)}.json`);

export async function loadCollaborationState(
  documentId: string,
): Promise<CollaborationState | null> {
  try {
    const raw = JSON.parse(await readFile(stateFileFor(documentId), 'utf8')) as {
      ownerId?: string;
      ownerEmail?: string | null;
    };
    return normalizeCollaborationState(raw, {
      documentId,
      ownerId: raw.ownerId ?? '',
      ownerEmail: raw.ownerEmail ?? null,
    });
  } catch (error) {
    ignoreCaughtError(
      'load collaboration state in image collaboration',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return null;
  }
}

export async function ensureCollaborationState(
  documentId: string,
  ownerId: string,
  ownerEmail: string | null,
): Promise<CollaborationState> {
  const existing = await loadCollaborationState(documentId);
  if (existing && existing.ownerId === ownerId) {
    return ownerEmail && !existing.ownerEmail ? { ...existing, ownerEmail } : existing;
  }
  return emptyCollaborationState(documentId, ownerId, ownerEmail);
}

export async function saveCollaborationState(
  state: CollaborationState,
): Promise<CollaborationState> {
  const normalized = normalizeCollaborationState(
    { ...state, updatedAt: new Date().toISOString() },
    { documentId: state.documentId, ownerId: state.ownerId, ownerEmail: state.ownerEmail },
  );
  await mkdir(root, { recursive: true });
  await writeFile(stateFileFor(normalized.documentId), JSON.stringify(normalized));
  return normalized;
}

export async function deleteCollaborationState(documentId: string): Promise<void> {
  await rm(stateFileFor(documentId), { force: true });
  await rm(versionDirFor(documentId), { recursive: true, force: true });
}

/** Every collaboration record on the server (shared-with-me / team views). */
export async function listCollaborationStates(): Promise<CollaborationState[]> {
  try {
    const files = (await readdir(root)).filter((f) => f.endsWith('.json'));
    const states = await Promise.all(
      files.map((f) => loadCollaborationState(f.replace(/\.json$/, ''))),
    );
    return states.filter((s): s is CollaborationState => s !== null && !!s.ownerId);
  } catch (error) {
    ignoreCaughtError(
      'files in image collaboration',
      error,
      'best-effort teardown; the primary outcome is already decided',
    );
    return [];
  }
}

export const hashShareToken = (token: string) => createHash('sha256').update(token).digest('hex');

export function generateShareToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, tokenHash: hashShareToken(token) };
}

export async function saveVersionSnapshot(
  documentId: string,
  versionId: string,
  doc: ImageDocument,
): Promise<number> {
  const content = JSON.stringify(doc);
  await mkdir(versionDirFor(documentId), { recursive: true });
  await writeFile(versionFileFor(documentId, versionId), content);
  return Buffer.byteLength(content);
}

export async function loadVersionSnapshot(
  documentId: string,
  versionId: string,
): Promise<ImageDocument | null> {
  try {
    return JSON.parse(
      await readFile(versionFileFor(documentId, versionId), 'utf8'),
    ) as ImageDocument;
  } catch (error) {
    ignoreCaughtError(
      'load version snapshot in image collaboration',
      error,
      'best-effort teardown; the primary outcome is already decided',
    );
    return null;
  }
}

export async function deleteVersionSnapshot(documentId: string, versionId: string) {
  await rm(versionFileFor(documentId, versionId), { force: true });
}

const escapeXml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Deterministic procedural stock artwork per motif (server-rendered). */
function stockSvg(asset: StockAsset, width: number, height: number, watermark: boolean): string {
  const [light, mid, dark] = asset.colors;
  const w = width;
  const h = height;
  const motif = (() => {
    switch (asset.motif) {
      case 'mountains':
        return `<circle cx="${w * 0.72}" cy="${h * 0.28}" r="${h * 0.11}" fill="${light}"/><polygon points="0,${h} ${w * 0.34},${h * 0.34} ${w * 0.58},${h}" fill="${mid}"/><polygon points="${w * 0.3},${h} ${w * 0.62},${h * 0.22} ${w},${h}" fill="${dark}"/>`;
      case 'waves':
        return [0.45, 0.6, 0.75, 0.9]
          .map(
            (y, i) =>
              `<path d="M0 ${h * y} Q ${w * 0.25} ${h * (y - 0.09)} ${w * 0.5} ${h * y} T ${w} ${h * y} V ${h} H 0 Z" fill="${[light, mid, dark, dark][i]}" opacity="${0.55 + i * 0.15}"/>`,
          )
          .join('');
      case 'city':
        return Array.from({ length: 14 }, (_, i) => {
          const bw = w / 14;
          const bh = h * (0.3 + ((i * 37) % 50) / 100);
          return `<rect x="${i * bw + 2}" y="${h - bh}" width="${bw - 4}" height="${bh}" fill="${i % 3 ? dark : mid}"/>`;
        }).join('');
      case 'forest':
        return Array.from({ length: 18 }, (_, i) => {
          const x = (i / 18) * w;
          const th = h * (0.35 + ((i * 29) % 40) / 100);
          return `<polygon points="${x},${h} ${x + w / 36},${h - th} ${x + w / 18},${h}" fill="${i % 2 ? dark : mid}"/>`;
        }).join('');
      case 'desert':
        return `<circle cx="${w * 0.3}" cy="${h * 0.3}" r="${h * 0.12}" fill="${light}"/><path d="M0 ${h * 0.62} Q ${w * 0.4} ${h * 0.42} ${w} ${h * 0.66} V ${h} H 0 Z" fill="${mid}"/><path d="M0 ${h * 0.82} Q ${w * 0.55} ${h * 0.62} ${w} ${h * 0.86} V ${h} H 0 Z" fill="${dark}"/>`;
      case 'sky':
        return [0.25, 0.42, 0.6]
          .map(
            (y, i) =>
              `<ellipse cx="${w * (0.3 + i * 0.22)}" cy="${h * y}" rx="${w * 0.2}" ry="${h * 0.07}" fill="#ffffff" opacity="${0.85 - i * 0.18}"/>`,
          )
          .join('');
      case 'texture':
        return Array.from({ length: 90 }, (_, i) => {
          const x = ((i * 173) % 100) / 100;
          const y = ((i * 257) % 100) / 100;
          return `<circle cx="${x * w}" cy="${y * h}" r="${2 + (i % 5)}" fill="${i % 2 ? mid : dark}" opacity="0.16"/>`;
        }).join('');
      default:
        return `<circle cx="${w * 0.32}" cy="${h * 0.4}" r="${h * 0.42}" fill="${light}" opacity="0.65"/><circle cx="${w * 0.68}" cy="${h * 0.62}" r="${h * 0.5}" fill="${dark}" opacity="0.55"/>`;
    }
  })();
  const mark = watermark
    ? `<g transform="rotate(-24 ${w / 2} ${h / 2})"><text x="${w / 2}" y="${h / 2}" text-anchor="middle" font-family="sans-serif" font-size="${Math.max(18, h / 14)}" fill="#ffffff" opacity="0.55">${escapeXml(asset.attribution)} — preview</text></g>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${light}"/><stop offset="1" stop-color="${mid}"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#g)"/>${motif}${mark}</svg>`;
}

export async function renderStockAsset(
  asset: StockAsset,
  options: { width?: number | undefined; height?: number; watermark?: boolean } = {},
): Promise<Buffer> {
  const width = Math.min(2400, Math.max(16, Math.floor(options.width ?? 1200)));
  const height = Math.min(
    2400,
    Math.max(16, Math.floor(options.height ?? Math.round((width * asset.height) / asset.width))),
  );
  return sharp(Buffer.from(stockSvg(asset, width, height, options.watermark === true)))
    .png()
    .toBuffer();
}
