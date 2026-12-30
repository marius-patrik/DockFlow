import type {
  DesignRuleSettings,
  TeardropShape,
  TuningProfile,
  ViaProtectionSide,
} from './board-setup';
import { defaultDesignRuleSettings } from './default-design-rule-settings';
import { FALLBACK_DELAY_PS_PER_MM, VIA_PROTECTION_FIELDS } from './design-rule-settings';
import { bool } from './design-rule-settings-bool';
import { clamp } from './design-rule-settings-clamp';
import { isRecord } from './design-rule-settings-is-record';
import { normalizeTeardropShape } from './design-rule-settings-normalize-teardrop-shape';

const text = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.slice(0, max) : '';

function normalizePartialTeardrop(raw: unknown): Partial<TeardropShape> {
  if (!isRecord(raw)) return {};
  const defaults = defaultDesignRuleSettings().teardrops;
  const full = normalizeTeardropShape(raw, defaults);
  const partial: Partial<TeardropShape> = {};
  for (const key of Object.keys(full) as Array<keyof TeardropShape>)
    if (typeof raw[key] === typeof defaults[key]) partial[key] = full[key] as never;
  return partial;
}

function normalizeSide(raw: unknown, base: ViaProtectionSide): ViaProtectionSide {
  const source = isRecord(raw) ? raw : {};
  return {
    tenting: bool(source.tenting, base.tenting),
    covering: bool(source.covering, base.covering),
    plugging: bool(source.plugging, base.plugging),
    filling: bool(source.filling, base.filling),
  };
}

function normalizePartialSide(raw: unknown): Partial<ViaProtectionSide> {
  if (!isRecord(raw)) return {};
  const partial: Partial<ViaProtectionSide> = {};
  for (const field of VIA_PROTECTION_FIELDS)
    if (typeof raw[field] === 'boolean') partial[field] = raw[field];
  return partial;
}

function boolRecord(raw: unknown, cap: number): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  if (!isRecord(raw)) return out;
  for (const [key, value] of Object.entries(raw).slice(0, cap))
    if (typeof value === 'boolean' && key) out[key.slice(0, 128)] = value;
  return out;
}

/** Junk-tolerant normalisation: old/absent settings become defaults. */
export function normalizeDesignRuleSettings(raw: unknown): DesignRuleSettings {
  const defaults = defaultDesignRuleSettings();
  if (!isRecord(raw)) return defaults;
  const teardrops = isRecord(raw.teardrops) ? raw.teardrops : {};
  const protection = isRecord(raw.viaProtection) ? raw.viaProtection : {};
  const perClassTeardrops: Record<string, Partial<TeardropShape>> = {};
  if (isRecord(teardrops.perNetClass))
    for (const [name, value] of Object.entries(teardrops.perNetClass).slice(0, 200))
      if (name) perClassTeardrops[name.slice(0, 64)] = normalizePartialTeardrop(value);
  const perClassProtection: DesignRuleSettings['viaProtection']['perNetClass'] = {};
  if (isRecord(protection.perNetClass))
    for (const [name, value] of Object.entries(protection.perNetClass).slice(0, 200))
      if (name && isRecord(value))
        perClassProtection[name.slice(0, 64)] = {
          ...(isRecord(value.front) ? { front: normalizePartialSide(value.front) } : {}),
          ...(isRecord(value.back) ? { back: normalizePartialSide(value.back) } : {}),
        };
  const profiles: TuningProfile[] = [];
  if (Array.isArray(raw.tuningProfiles))
    for (const entry of raw.tuningProfiles.slice(0, 100)) {
      if (!isRecord(entry) || !text(entry.name, 64)) continue;
      const layerDelay: Record<string, number> = {};
      if (isRecord(entry.layerDelayPsPerMm))
        for (const [layer, delay] of Object.entries(entry.layerDelayPsPerMm).slice(0, 64))
          if (layer) layerDelay[layer.slice(0, 20)] = clamp(delay, 0.1, 100, 0) || 0.1;
      profiles.push({
        name: text(entry.name, 64),
        netClasses: Array.isArray(entry.netClasses)
          ? entry.netClasses
              .filter((name): name is string => typeof name === 'string' && name.length > 0)
              .slice(0, 100)
              .map((name) => name.slice(0, 64))
          : [],
        defaultDelayPsPerMm: clamp(entry.defaultDelayPsPerMm, 0.1, 100, FALLBACK_DELAY_PS_PER_MM),
        layerDelayPsPerMm: layerDelay,
      });
    }
  return {
    teardrops: {
      ...normalizeTeardropShape(teardrops, defaults.teardrops),
      perNetClass: perClassTeardrops,
      perPad: boolRecord(teardrops.perPad, 10_000),
      perVia: boolRecord(teardrops.perVia, 10_000),
    },
    tuningProfiles: profiles,
    viaProtection: {
      front: normalizeSide(protection.front, defaults.viaProtection.front),
      back: normalizeSide(protection.back, defaults.viaProtection.back),
      perNetClass: perClassProtection,
    },
  };
}
