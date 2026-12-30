import type { ErcSettings } from './schematic';

export function removeExclusion(settings: ErcSettings, index: number): ErcSettings {
  return { ...settings, exclusions: settings.exclusions.filter((_, i) => i !== index) };
}
