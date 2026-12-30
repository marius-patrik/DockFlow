import { type BoardTheme, HEX } from './board-appearance';

export function parseBoardTheme(text: string): BoardTheme {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Board theme is not valid JSON');
  }
  const record = parsed as { name?: unknown; colours?: unknown; colors?: unknown };
  const raw = (record.colours ?? record.colors) as Record<string, unknown> | undefined;
  if (!raw || typeof raw !== 'object') throw new Error('Board theme has no colours object');
  const colours: Record<string, string> = {};
  for (const [layer, hex] of Object.entries(raw))
    if (typeof hex === 'string' && HEX.test(hex)) colours[layer] = hex.toLowerCase();
  if (Object.keys(colours).length === 0)
    throw new Error('Board theme has no valid #rrggbb colours');
  return { id: 'custom', name: typeof record.name === 'string' ? record.name : 'Custom', colours };
}
