import { type MultilevelDef, NUMFMT } from './lists';
import { normalizeMultilevel } from './normalize-multilevel';

export function parseAbstractNumXml(xml: string): {
  def: MultilevelDef;
  overrides: Record<number, number>;
} {
  const name = /<w:name w:val="([^"]*)"/.exec(xml)?.[1] ?? 'Imported list';
  const rev = Object.fromEntries(Object.entries(NUMFMT).map(([k, v]) => [v, k]));
  const levels: unknown[] = [];
  for (const m of xml.matchAll(/<w:lvl w:ilvl="(\d)">([\s\S]*?)<\/w:lvl>/g)) {
    const body = m[2] ?? '';
    levels[Number(m[1])] = {
      style: rev[/<w:numFmt w:val="([^"]+)"/.exec(body)?.[1] ?? 'decimal'] ?? 'decimal',
      format:
        /<w:lvlText w:val="([^"]*)"/
          .exec(body)?.[1]
          ?.replace(/&quot;/g, '"')
          .replace(/&lt;/g, '<')
          .replace(/&amp;/g, '&') ?? '',
      bullet: /<w:lvlText w:val="([^"]*)"/.exec(body)?.[1] ?? '•',
      indentCm: Number(/w:left="(\d+)"/.exec(body)?.[1] ?? 357) / 567,
      hangingCm: Number(/w:hanging="(\d+)"/.exec(body)?.[1] ?? 357) / 567,
      restartAfter: /<w:lvlRestart w:val="(\d+)"/.test(body)
        ? Number(/<w:lvlRestart w:val="(\d+)"/.exec(body)![1]) - 1
        : null,
    };
  }
  const overrides: Record<number, number> = {};
  for (const m of xml.matchAll(/<w:lvlOverride w:ilvl="(\d)"><w:startOverride w:val="(\d+)"/g))
    overrides[Number(m[1])] = Number(m[2]);
  return { def: normalizeMultilevel({ id: 'imported', name, levels }), overrides };
}
