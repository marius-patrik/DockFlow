import { parseCssColor } from '@dockflow/lib/color/parse-css-color';
import { newId, type Swatch, type VectorDocument } from '../model';

export function importSwatchLibrary(doc: VectorDocument, json: string): VectorDocument {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error('Swatch library is not valid JSON');
  }
  const record = parsed as Record<string, unknown>;
  if (record.format !== 'dockflow-swatch-library' || !Array.isArray(record.swatches))
    throw new Error('Not a dockflow-swatch-library file');
  const name = typeof record.name === 'string' ? record.name : 'Imported library';
  const existing = new Set(doc.swatches.map((s) => `${s.name}|${s.color.toLowerCase()}`));
  const added: Swatch[] = [];
  for (const raw of record.swatches as Record<string, unknown>[]) {
    if (typeof raw.name !== 'string' || typeof raw.color !== 'string') continue;
    if (!parseCssColor(raw.color)) continue;
    if (existing.has(`${raw.name}|${raw.color.toLowerCase()}`)) continue;
    // Licensed colour books are import-only (2026-12-28): the
    // user's own book file carries exact spot definitions, so preserve
    // validated colour mode/values/alternate instead of dropping them
    // to the resolved hex alone. Junk values are dropped, never trusted.
    const numbers = (v: unknown): number[] | undefined =>
      Array.isArray(v) &&
      v.length > 0 &&
      v.every((n) => typeof n === 'number' && Number.isFinite(n))
        ? (v as number[]).slice(0, 4)
        : undefined;
    const modes = ['cmyk', 'rgb', 'hsb', 'web', 'lab', 'grayscale'];
    const colorMode = modes.includes(raw.colorMode as string)
      ? (raw.colorMode as Swatch['colorMode'])
      : undefined;
    const values = numbers(raw.values);
    const alternateRaw = raw.alternate as Record<string, unknown> | undefined;
    const alternateValues = alternateRaw ? numbers(alternateRaw.values) : undefined;
    const alternate =
      alternateRaw &&
      (alternateRaw.mode === 'lab' || alternateRaw.mode === 'cmyk') &&
      alternateValues
        ? { mode: alternateRaw.mode as 'lab' | 'cmyk', values: alternateValues }
        : undefined;
    added.push({
      id: newId('swatch'),
      name: raw.name,
      color: raw.color,
      kind: ['process', 'spot', 'gradient', 'pattern'].includes(raw.kind as string)
        ? (raw.kind as Swatch['kind'])
        : 'process',
      global: raw.global === true,
      library: name,
      group: typeof raw.group === 'string' ? raw.group : name,
      ...(colorMode ? { colorMode } : {}),
      ...(values ? { values } : {}),
      ...(alternate ? { alternate } : {}),
    });
  }
  return { ...doc, swatches: [...doc.swatches, ...added] };
}
