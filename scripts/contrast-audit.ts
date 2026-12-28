/**
 * WCAG 2.2 AA contrast audit over theme variables (UX §7/§23,
 * STYLING-ENGINE §A/§K). Checks every built-in profile, light + dark,
 * over the declared contrast pairs in src/lib/contrast/ — the same
 * engine behind the theme-editor warnings. Pre-existing failures are
 * pinned in contrast-baseline.yaml (only shrinks); new failures fail
 * verify.
 * Usage: bun scripts/contrast-audit.ts [--write-baseline]
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseYaml } from '../src/lib/parse-yaml';
import { stringifyYaml } from '../src/lib/stringify-yaml';

const root = path.join(import.meta.dir, '..');
type Rgba = [number, number, number, number];

function oklchToRgb(l: number, c: number, hDeg: number): Rgba {
  const h = (hDeg * Math.PI) / 180;
  const a = c * Math.cos(h);
  const b = c * Math.sin(h);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ];
  const enc = lin.map((v) => {
    const x = Math.min(1, Math.max(0, v));
    return (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055) * 255;
  });
  return [enc[0]!, enc[1]!, enc[2]!, 1];
}

function parseColor(raw: string, vars: Map<string, string>, depth = 0): Rgba | null {
  if (depth > 8) return null;
  const s = raw.trim();
  const varMatch = s.match(/^var\((--[a-z0-9-]+)(?:,\s*(.+))?\)$/i);
  if (varMatch) {
    const v = vars.get(varMatch[1]!);
    return v
      ? parseColor(v, vars, depth + 1)
      : varMatch[2]
        ? parseColor(varMatch[2], vars, depth + 1)
        : null;
  }
  if (s === 'transparent') return [0, 0, 0, 0];
  const hex = s.match(/^#([0-9a-f]{3,8})$/i);
  if (hex) {
    let h = hex[1]!;
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join('');
    if (h.length === 6) h += 'ff';
    if (h.length !== 8) return null;
    const [r = 0, g = 0, b = 0, a = 255] = [0, 2, 4, 6].map((i) =>
      Number.parseInt(h.slice(i, i + 2), 16),
    );
    return [r, g, b, a / 255] as Rgba;
  }
  const oklch = s.match(
    /^oklch\(\s*([\d.]+%?)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)$/i,
  );
  if (oklch) {
    const l = oklch[1]!.endsWith('%')
      ? Number.parseFloat(oklch[1]!) / 100
      : Number.parseFloat(oklch[1]!);
    const rgb = oklchToRgb(l, Number.parseFloat(oklch[2]!), Number.parseFloat(oklch[3]!));
    if (oklch[4])
      rgb[3] = oklch[4].endsWith('%')
        ? Number.parseFloat(oklch[4]) / 100
        : Number.parseFloat(oklch[4]);
    return rgb;
  }
  const rgb = s.match(
    /^rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:\s*[/,]\s*([\d.]+%?))?\s*\)$/i,
  );
  if (rgb) {
    const a = rgb[4]
      ? rgb[4].endsWith('%')
        ? Number.parseFloat(rgb[4]) / 100
        : Number.parseFloat(rgb[4])
      : 1;
    return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3]), a];
  }
  const mix = s.match(/^color-mix\(in oklch,\s*(.+?)\s+([\d.]+)%,\s*(.+?)(?:\s+([\d.]+)%)?\)$/i);
  if (mix) {
    const first = parseColor(mix[1]!, vars, depth + 1);
    const second = parseColor(mix[3]!, vars, depth + 1);
    if (!first || !second) return null;
    // Premultiplied sRGB blend, mirroring src/lib/contrast/resolve-var-color
    // (approximation of the oklch mix, close enough for the audit).
    const firstPct = Number.parseFloat(mix[2]!);
    const secondPct = mix[4] ? Number.parseFloat(mix[4]) : 100 - firstPct;
    const total = firstPct + secondPct;
    if (total <= 0) return null;
    const weight = firstPct / total;
    const scale = Math.min(1, total / 100);
    const alpha = (first[3] * weight + second[3] * (1 - weight)) * scale;
    const blend = (a: number, b: number, aAlpha: number, bAlpha: number) =>
      alpha > 0 ? (a * aAlpha * weight + b * bAlpha * (1 - weight)) / (alpha / scale) : 0;
    return [
      blend(first[0], second[0], first[3], second[3]),
      blend(first[1], second[1], first[3], second[3]),
      blend(first[2], second[2], first[3], second[3]),
      alpha,
    ];
  }
  return null;
}

function luminance([r, g, b]: Rgba): number {
  const f = (v: number) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function ratio(fg: Rgba, bg: Rgba): number {
  const a =
    fg[3] >= 1 ? fg : (fg.map((v, i) => (i < 3 ? v * fg[3] + bg[i]! * (1 - fg[3]) : 1)) as Rgba);
  const [hi, lo] = [luminance(a), luminance(bg)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

/** Base CSS vars: generated theme defaults + index.css blocks. */
function baseVars(mode: 'dark' | 'light'): Map<string, string> {
  const css =
    readFileSync(path.join(root, 'src/theme-defaults.generated.css'), 'utf8') +
    readFileSync(path.join(root, 'src/index.css'), 'utf8');
  const vars = new Map<string, string>();
  for (const selector of [':root', mode === 'dark' ? '.dark' : '.light']) {
    const re = new RegExp(`(?:^|\\n)${selector.replace('.', '\\.')}\\s*\\{([^}]*)\\}`, 'g');
    for (const block of css.matchAll(re)) {
      for (const decl of block[1]!.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi))
        vars.set(decl[1]!, decl[2]!.trim());
    }
  }
  return vars;
}

interface Failure {
  key: string;
  ratio: number;
  threshold: number;
  /** Resolved colours, for alias dedupe against pinned pairs. */
  colours?: string;
}

function auditProfile(
  name: string,
  mode: 'dark' | 'light',
  overrides: Record<string, string>,
): Failure[] {
  const vars = baseVars(mode);
  for (const [k, v] of Object.entries(overrides)) vars.set(k, v);
  const failures: Failure[] = [];
  const check = (fgVar: string, bgVar: string, threshold: number) => {
    const fgRaw = vars.get(fgVar);
    const bgRaw = vars.get(bgVar);
    if (!fgRaw || !bgRaw) return;
    const fg = parseColor(fgRaw, vars);
    let bg = parseColor(bgRaw, vars);
    if (!fg || !bg || bg[3] === 0) return;
    // A translucent surface (e.g. search-match highlight #ea5c0055) is
    // seen composited over the app background, not as its opaque hue.
    if (bg[3] < 1 && bgVar !== '--background') {
      const surfaceRaw = vars.get('--background');
      const surface = surfaceRaw ? parseColor(surfaceRaw, vars) : null;
      if (surface) {
        const alpha = bg[3];
        bg = [
          bg[0] * alpha + surface[0] * (1 - alpha),
          bg[1] * alpha + surface[1] * (1 - alpha),
          bg[2] * alpha + surface[2] * (1 - alpha),
          1,
        ];
      }
    }
    const r = ratio(fg, bg);
    if (r < threshold)
      failures.push({
        key: `${name}/${mode} ${fgVar} on ${bgVar}`,
        ratio: Math.round(r * 100) / 100,
        threshold,
        colours: `${name}/${mode} ${fg.join(',')} on ${bg.join(',')} @${threshold}`,
      });
  };
  for (const fgVar of vars.keys()) {
    if (!fgVar.endsWith('-foreground') && fgVar !== '--foreground') continue;
    const rawBase =
      fgVar === '--foreground' ? '--background' : fgVar.slice(0, -'-foreground'.length);
    // An inactive foreground sits on its surface's background
    // (--activitybar-inactive-foreground on --activitybar-background).
    const base = rawBase.replace(/-inactive$/, '');
    if (fgVar.includes('-glyph-')) continue; // glyph sits on coloured disc, close-hover pair covers it
    // Inactive activity-bar icons sit on the activity-bar surface, not
    // the app background (a profile may paint that bar a saturated
    // colour/gradient while the app background stays light).
    const bgVar =
      fgVar === '--activitybar-inactive-foreground'
        ? '--activitybar-background'
        : vars.has(`${base}-background`)
          ? `${base}-background`
          : vars.has(`${base}-button-background`) &&
              parseColor(vars.get(`${base}-button-background`)!, vars)?.[3]
            ? `${base}-button-background`
            : vars.has(base)
              ? base
              : '--background';
    const soft = /inactive|muted|placeholder|disabled/.test(fgVar);
    check(fgVar, bgVar, soft ? 3 : 4.5);
    if (fgVar === '--muted-foreground') check(fgVar, '--background', 4.5);
  }
  check('--ring', '--background', 3);
  return failures;
}

const all: Failure[] = [];
for (const mode of ['dark', 'light'] as const) all.push(...auditProfile('defaults', mode, {}));
const profilesDir = path.join(root, 'profiles');
if (existsSync(profilesDir)) {
  for (const name of readdirSync(profilesDir).sort()) {
    const file = path.join(profilesDir, name, 'color.yaml');
    if (!existsSync(file)) continue;
    const doc = parseYaml<{ settings?: Record<string, Record<string, Record<string, string>>> }>(
      readFileSync(file, 'utf8'),
    );
    const themeVars = doc?.settings?.['appearance.themeVars'] ?? {};
    for (const mode of ['dark', 'light'] as const) {
      if (themeVars[mode]) all.push(...auditProfile(name, mode, themeVars[mode]));
    }
  }
}
const packsDir = path.join(root, '.data', 'resourcepacks');
if (existsSync(packsDir)) {
  for (const name of readdirSync(packsDir).sort()) {
    const file = path.join(packsDir, name, 'themes', `${name}.json`);
    if (!existsSync(file)) continue;
    const doc = JSON.parse(readFileSync(file, 'utf8')) as {
      settings?: Record<string, Record<string, Record<string, string>>>;
    };
    const themeVars = doc?.settings?.['appearance.themeVars'] ?? {};
    for (const mode of ['dark', 'light'] as const) {
      if (themeVars[mode]) all.push(...auditProfile(name, mode, themeVars[mode]));
    }
  }
}
all.sort((a, b) => a.key.localeCompare(b.key));

const baselinePath = path.join(root, 'scripts/contrast-baseline.yaml');
const baseline: Failure[] = existsSync(baselinePath)
  ? parseYaml<Failure[]>(readFileSync(baselinePath, 'utf8'))
  : [];
if (process.argv.includes('--write-baseline')) {
  // Shrink-only: keep baseline keys that still fail, with current ratios.
  // Alias failures (same colours as a pinned pair) are not added, so
  // writing the baseline can never grow it.
  const pinnedKeys = new Set(baseline.map((f) => f.key));
  const kept = all.filter((f) => pinnedKeys.has(f.key));
  writeFileSync(
    baselinePath,
    stringifyYaml(kept.map(({ key, ratio, threshold }) => ({ key, ratio, threshold }))),
  );
  console.log(
    `contrast-audit: baseline written (${kept.length} pinned failures, was ${baseline.length})`,
  );
  process.exit(0);
}
const pinned = new Map(baseline.map((f) => [f.key, f.ratio]));
// A new var that merely aliases a pinned pair's exact colours in the same
// profile/mode (e.g. --checkbox-checked-* = --primary*) is not a new
// failure; if it later diverges from those colours it becomes one.
const pinnedColours = new Set(all.filter((f) => pinned.has(f.key)).map((f) => f.colours));
const fresh = all.filter(
  (f) =>
    (!pinned.has(f.key) && !pinnedColours.has(f.colours)) ||
    f.ratio < (pinned.get(f.key) ?? 0) - 0.01,
);
const fixed = baseline.filter((f) => !all.some((a) => a.key === f.key));
for (const f of all)
  console.log(
    `  ${pinned.has(f.key) ? 'pinned' : pinnedColours.has(f.colours) ? 'alias ' : 'NEW   '} ${f.key}: ${f.ratio}:1 < ${f.threshold}:1`,
  );
if (fixed.length)
  console.log(
    `contrast-audit: ${fixed.length} pinned failure(s) fixed — shrink baseline (--write-baseline)`,
  );
if (fresh.length) {
  console.error(`contrast-audit: ${fresh.length} new/worsened contrast failure(s)`);
  process.exit(1);
}
const aliasCount = all.filter((f) => !pinned.has(f.key)).length;
console.log(`contrast-audit: ok (${all.length - aliasCount} pinned, ${aliasCount} alias, 0 new)`);
