import type { LocationAvailability, TrackLocation } from './music-residency';
import { isLosslessFormat } from './music-residency-is-lossless-format';
import { kindOf } from './music-residency-kind-of';
import { numOrNull } from './music-residency-num-or-null';
import { str } from './music-residency-str';

function availabilityOf(value: unknown): LocationAvailability {
  const all: LocationAvailability[] = [
    'available',
    'offline',
    'permission-needed',
    'missing',
    'unknown',
  ];
  return all.includes(value as LocationAvailability) ? (value as LocationAvailability) : 'unknown';
}

/** Junk-tolerant repair of one stored location entry. */
export function normalizeTrackLocation(raw: unknown, fallbackId: string): TrackLocation | null {
  if (!raw || typeof raw !== 'object') return null;
  const entry = raw as Record<string, unknown>;
  const uri = str(entry.uri ?? entry.url ?? entry.path, 4000);
  if (!uri) return null;
  const format = str(entry.format, 32).toLowerCase() || null;
  return {
    id: str(entry.id, 128) || fallbackId,
    kind: kindOf(entry.kind),
    deviceId: str(entry.deviceId, 128),
    deviceName: str(entry.deviceName, 128),
    source: str(entry.source, 128),
    uri,
    format,
    sizeBytes: numOrNull(entry.sizeBytes),
    bitrateKbps: numOrNull(entry.bitrateKbps),
    lossless: entry.lossless === true || isLosslessFormat(format),
    availability: availabilityOf(entry.availability),
    preferred: entry.preferred === true,
    hash: str(entry.hash, 256),
    lastSeenAt: typeof entry.lastSeenAt === 'string' ? entry.lastSeenAt : null,
    primary: entry.primary === true,
  };
}
