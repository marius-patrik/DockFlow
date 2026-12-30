import { LOCATION_KINDS, type LocationKind } from './music-residency';

export function kindOf(value: unknown): LocationKind {
  return LOCATION_KINDS.includes(value as LocationKind) ? (value as LocationKind) : 'remote';
}
