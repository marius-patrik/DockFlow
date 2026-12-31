import { CONVERT_PROFILES, type ConvertProfile } from './video-convert';

export function profileById(id: string): ConvertProfile | null {
  return CONVERT_PROFILES.find((p) => p.id === id) ?? null;
}
