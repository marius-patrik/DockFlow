import type { FollowWith, ListLevelDef, MultilevelDef } from './lists';
import { lvl } from './lists-lvl';

const num = (v: unknown, d: number, lo: number, hi: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;

const str = (v: unknown, d: string, max = 64) => (typeof v === 'string' && v ? v.slice(0, max) : d);

export function normalizeMultilevel(raw: unknown): MultilevelDef {
  const r = (raw ?? {}) as Record<string, unknown>;
  const levels = Array.isArray(r.levels) ? r.levels : [];
  return {
    id: str(r.id, 'custom'),
    name: str(r.name, 'Custom list'),
    levels: Array.from({ length: 9 }, (_, i) => {
      const l = (levels[i] ?? {}) as Record<string, unknown>;
      const base = lvl(i);
      return {
        ...base,
        format: str(l.format, base.format, 32),
        style: (
          [
            'decimal',
            'decimalParen',
            'lowerAlpha',
            'upperAlpha',
            'lowerRoman',
            'upperRoman',
            'padded',
            'bullet',
            'none',
          ] as const
        ).includes(l.style as never)
          ? (l.style as ListLevelDef['style'])
          : base.style,
        bullet: str(l.bullet, base.bullet, 4),
        bulletFont: str(l.bulletFont, base.bulletFont),
        bulletSizePt: num(l.bulletSizePt, base.bulletSizePt, 6, 72),
        bulletColour: /^#[0-9a-f]{6}$/i.test(String(l.bulletColour))
          ? String(l.bulletColour)
          : base.bulletColour,
        pictureBullet:
          typeof l.pictureBullet === 'string' && l.pictureBullet.startsWith('data:image/')
            ? l.pictureBullet.slice(0, 200000)
            : null,
        indentCm: num(l.indentCm, base.indentCm, 0, 10),
        hangingCm: num(l.hangingCm, base.hangingCm, 0, 5),
        follow: (['tab', 'space', 'nothing'] as const).includes(l.follow as never)
          ? (l.follow as FollowWith)
          : 'tab',
        linkedStyle: typeof l.linkedStyle === 'string' ? l.linkedStyle.slice(0, 64) : null,
        restartAfter:
          typeof l.restartAfter === 'number'
            ? Math.min(8, Math.max(0, Math.round(l.restartAfter)))
            : base.restartAfter,
        legal: l.legal === true,
      };
    }),
  };
}
