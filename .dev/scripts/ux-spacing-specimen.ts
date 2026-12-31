/**
 * Spacing/layout + discoverability specimen (UX §2 + §6, TODO rows
 * 3–4): renders the shared systems — alignment edges, density steps,
 * scrollbar gutter/shadows, concentric radii, component vocabulary,
 * switcher entries, three-ways panel catalogue — from the real libs
 * (buildSwitcherEntries, panelCatalogueIds, panelDensityAudit) with
 * theme-token colours, measures alignment geometry in the page at
 * 100%/125%/150% device scale, and screenshots each scale. Specimen,
 * not the live client: product surfaces stay configurable through
 * the theme/settings system.
 *
 * Usage: bun .dev/scripts/ux-spacing-specimen.ts [--out <dir>]
 * Default out: ~/workspace/screenshots/todo-final-a
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { panelDensityAudit } from '../../packages/client/src/lib/density/panel-density-audit';
import { panelCatalogueIds } from '../../packages/client/src/lib/discoverability/panel-catalogue-ids';
import { buildSwitcherEntries } from '../../packages/client/src/lib/switcher/build-switcher-entries';
import { pwtestDir } from './pwtest-dir';
import { resolveChromeBin } from './resolve-chrome-bin';

function panelSources(dir: string): { path: string; source: string }[] {
  const out: { path: string; source: string }[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...panelSources(full));
    else if (entry.endsWith('.tsx'))
      out.push({ path: path.relative(process.cwd(), full), source: readFileSync(full, 'utf8') });
  }
  return out;
}

function escapeHtml(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

/** Specimen HTML: every §2/§6 system on one measured page. */
export function uxSpacingSpecimenHtml(): string {
  const catalogue = panelCatalogueIds();
  const entries = buildSwitcherEntries({
    // Open panels MRU-ordered, active (agent) excluded — the order
    // orderSwitcherCandidates produces in the live switcher.
    openCandidates: ['editor:docs/plan.md', 'files'],
    recents: [
      { kind: 'chat', id: '7', label: 'Plan the launch', at: 3 },
      { kind: 'table', id: 'public.tasks', label: 'tasks', detail: 'public', at: 2 },
      { kind: 'site', id: 'https://example.com/docs', label: 'Example docs', at: 1 },
    ],
    recentFiles: ['docs/plan.md', 'diagrams/flow.mmd'],
    openFiles: ['docs/plan.md'],
    favourites: ['table:public.tasks'],
    recentLimit: 10,
  });
  const density = panelDensityAudit(
    panelSources(path.join(process.cwd(), 'packages/client/src/panels')),
  );
  const bypasses = density.reduce((sum, verdict) => sum + verdict.fixedHeights, 0);
  const mapped = density.reduce((sum, verdict) => sum + verdict.mappedHeights, 0);
  const switcherRows = entries
    .map((entry) => {
      const badge = entry.type === 'panel' ? 'panel' : entry.entity.kind;
      const label = entry.type === 'panel' ? entry.id : entry.entity.label;
      const detail = entry.type === 'panel' ? '' : (entry.entity.detail ?? '');
      return `<div class="row"><span class="badge">${badge}</span><span class="grow">${escapeHtml(
        label,
      )}</span><span class="muted">${escapeHtml(detail)}</span></div>`;
    })
    .join('');
  const catalogueChips = catalogue.map((id) => `<span class="badge">${id}</span>`).join(' ');
  const bars = ['Titlebar', 'Tab bar', 'Sidebar', 'Status bar']
    .map(
      (label) =>
        `<div class="bar" data-align="${label}"><span class="icon"></span>${label}<span class="grow"></span><span class="badge">shared edge</span></div>`,
    )
    .join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>Dockflow UX spacing specimen</title><style>
:root{--background:#101014;--card:#17171d;--foreground:#f2f2f5;--muted:#a1a1aa;
--border:#2a2a33;--accent:#26262f;--primary:#e8e8ec;--on-primary:#17171d;
--radius:10px;--radius-inner:6px;--gap:8px;--hairline:1px}
*{box-sizing:border-box}body{margin:0;padding:24px;background:var(--background);
color:var(--foreground);font:14px/1.45 system-ui,sans-serif}
h1{font-size:20px;margin:0 0 4px}h2{font-size:13px;text-transform:uppercase;
letter-spacing:.06em;color:var(--muted);margin:0 0 8px}
p{color:var(--muted);margin:0 0 16px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}
section{background:var(--card);border:var(--hairline) solid var(--border);
border-radius:var(--radius);padding:16px}
.bar{display:flex;align-items:center;gap:var(--gap);height:36px;padding:0 var(--gap);
border:var(--hairline) solid var(--border);border-radius:var(--radius-inner);margin-bottom:var(--gap)}
.icon{width:16px;height:16px;border-radius:4px;background:var(--muted);flex:none}
.grow{flex:1}.muted{color:var(--muted);font-size:12px}
.row{display:flex;align-items:center;gap:var(--gap);padding:6px 8px;border-radius:var(--radius-inner)}
.badge{background:var(--accent);border-radius:999px;padding:1px 8px;font-size:11px}
button{background:var(--primary);color:var(--on-primary);border:0;border-radius:8px;
padding:6px 12px;font:inherit;font-weight:600}
button.ghost{background:transparent;color:var(--foreground);border:var(--hairline) solid var(--border)}
.density-compact .row{height:28px}.density-comfortable .row{height:36px}.density-spacious .row{height:44px}
.scrollbox{height:96px;overflow-y:auto;scrollbar-gutter:stable;border:var(--hairline) solid var(--border);
border-radius:var(--radius-inner);padding:8px;box-shadow:inset 0 -14px 12px -12px rgb(0 0 0/.8)}
.scrollbox::-webkit-scrollbar{width:10px}.scrollbox::-webkit-scrollbar-thumb{background:#3a3a44;border-radius:999px}
.nested{border:var(--hairline) solid var(--border);border-radius:var(--radius);padding:8px}
.nested .nested{border-radius:var(--radius-inner);background:var(--accent)}
.toast{border:var(--hairline) solid var(--border);border-radius:var(--radius);padding:10px 12px;background:var(--accent)}
</style></head><body>
<h1>Spacing, layout &amp; discoverability specimen</h1>
<p>Specimen (not the live client) — switcher rows and the panel catalogue come from the
real libs; density audit over ${density.length} panel files: ${mapped} mapped heights,
${bypasses} fixed-height bypasses.</p>
<div class="grid">
<section><h2>Alignment — shared edges, icon pitch</h2>${bars}</section>
<section><h2>Switcher — recents + favourites, one list</h2>${switcherRows}</section>
<section><h2>Density — compact / comfortable / spacious</h2>
<div class="density-compact"><div class="row"><span class="icon"></span>Compact row</div></div>
<div class="density-comfortable"><div class="row"><span class="icon"></span>Comfortable row</div></div>
<div class="density-spacious"><div class="row"><span class="icon"></span>Spacious row</div></div>
</section>
<section><h2>Scrollbars — stable gutter, edge shadow</h2>
<div class="scrollbox">${'<div class="row">Scrollable row</div>'.repeat(10)}</div>
<p class="muted">Gutter reserved before scrolling (no layout shift); shadow marks more content.</p>
</section>
<section><h2>Corner radius — concentric nesting</h2>
<div class="nested">Outer surface, --radius<div class="nested" style="margin-top:8px">Inner surface, --radius-inner (outer − padding)</div></div>
</section>
<section><h2>Vocabulary — one component system</h2>
<div class="row"><button type="button">Primary</button><button type="button" class="ghost">Outline</button><span class="badge">Badge</span></div>
<div class="toast" style="margin-top:8px">Toast — quiet confirmation, Undo where reversible</div>
</section>
<section style="grid-column:1/-1"><h2>Three ways — panel catalogue (${catalogue.length})</h2>
<p class="muted">Visible tab-group + menu, command palette, context menu View → Panels — all enumerate panelCatalogueIds().</p>
${catalogueChips}</section>
</div></body></html>`;
}

async function main(): Promise<void> {
  const outIdx = process.argv.indexOf('--out');
  const outDir =
    outIdx >= 0 && process.argv[outIdx + 1]
      ? path.resolve(process.argv[outIdx + 1] as string)
      : path.join(homedir(), 'workspace/screenshots/todo-final-a');
  mkdirSync(outDir, { recursive: true });
  const chrome = resolveChromeBin();
  const playwrightEntry = path.join(pwtestDir(), 'node_modules/playwright-core/index.mjs');
  if (!chrome || !existsSync(playwrightEntry))
    throw new Error(`playwright-core/chrome not found under ${pwtestDir()}`);
  const { chromium } = (await import(pathToFileURL(playwrightEntry).href)) as any;
  const browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] });
  const htmlPath = path.join(outDir, 'specimen.html');
  writeFileSync(htmlPath, uxSpacingSpecimenHtml());
  const audit: Record<string, unknown> = {};
  for (const scale of [1, 1.25, 1.5]) {
    const page = await browser.newPage({
      viewport: { width: 1400, height: 1100 },
      deviceScaleFactor: scale,
    });
    await page.goto(pathToFileURL(htmlPath).href);
    const measured = await page.evaluate(() => {
      const bars = [...document.querySelectorAll('[data-align]')].map((element) => {
        const rect = element.getBoundingClientRect();
        const icon = element.querySelector('.icon')?.getBoundingClientRect();
        return { left: rect.left, right: rect.right, iconLeft: icon?.left ?? -1 };
      });
      return { devicePixelRatio: window.devicePixelRatio, bars };
    });
    const spread = (values: number[]) => Math.max(...values) - Math.min(...values);
    const aligned =
      spread(measured.bars.map((bar: { left: number }) => bar.left)) <= 0.5 &&
      spread(measured.bars.map((bar: { right: number }) => bar.right)) <= 0.5 &&
      spread(measured.bars.map((bar: { iconLeft: number }) => bar.iconLeft)) <= 0.5;
    audit[`scale-${scale}`] = { ...measured, aligned };
    if (!aligned) throw new Error(`alignment edges diverge at scale ${scale}`);
    const name = scale === 1 ? 'specimen.png' : `specimen-${Math.round(scale * 100)}.png`;
    await page.screenshot({ path: path.join(outDir, name), fullPage: true });
    console.log(`${name} aligned=${aligned} dpr=${measured.devicePixelRatio}`);
    await page.close();
  }
  writeFileSync(path.join(outDir, 'audit.json'), `${JSON.stringify(audit, null, 2)}\n`);
  await browser.close();
  console.log(`specimen written to ${outDir}`);
}

if (import.meta.main) await main();
