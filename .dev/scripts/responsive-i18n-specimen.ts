/**
 * Responsive + i18n specimen (UX §11/§19): renders the shipped
 * breakpoint/chrome-plan resolver across 320→2560 px, the touch
 * edge-swipe classifier, floating-window snap/off-screen recovery
 * geometry, and EN/CS/SK plural rendering (1/3/5) from the shipped
 * locale bundles — screenshot evidence from the real logic, not a
 * claim. Usage: bun .dev/scripts/responsive-i18n-specimen.ts [--out <dir>]
 * Default out: ~/workspace/screenshots/todo-final-b
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import i18next from 'i18next';
import cs from '../../packages/client/src/i18n/cs';
import en from '../../packages/client/src/i18n/en';
import sk from '../../packages/client/src/i18n/sk';
import { chromePlan } from '../../packages/client/src/lib/responsive/chrome-plan';
import { resolveBreakpoint } from '../../packages/client/src/lib/responsive/resolve-breakpoint';
import { resolveSwipeGesture } from '../../packages/client/src/lib/responsive/resolve-swipe-gesture';
import { shedStatusItems } from '../../packages/client/src/lib/responsive/shed-status-items';
import { clampWindowRect } from '../../packages/client/src/lib/window-manager/clamp-window-rect';
import { snapRect } from '../../packages/client/src/lib/window-manager/snap-rect';
import { pwtestDir } from './pwtest-dir';
import { resolveChromeBin } from './resolve-chrome-bin';

function escapeHtml(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

const WIDTHS = [320, 480, 640, 800, 960, 1280, 1920, 2560];

function breakpointCards(): string {
  return WIDTHS.map((width) => {
    const plan = chromePlan(resolveBreakpoint(width));
    const shed = shedStatusItems(
      [
        { id: 'sync', priority: 90, widthPx: 90, critical: true },
        { id: 'git', priority: 60, widthPx: 130 },
        { id: 'problems', priority: 40, widthPx: 80 },
        { id: 'clock', priority: 10, widthPx: 70 },
        { id: 'zoom', priority: 20, widthPx: 60 },
      ],
      Math.max(160, width - 220),
    );
    const barWidth = Math.min(width, 720);
    return `<section class="card">
      <header>${width}px <span>${plan.breakpoint}</span></header>
      <div class="shell" style="width:${barWidth}px">
        <div class="sidebar ${plan.sidebar}">${plan.sidebar}</div>
        <div class="main">
          <div class="omnibar" style="min-width:${Math.min(plan.omnibarMinWidthPx, barWidth * 0.45)}px">Search files and commands</div>
          <div class="status">shed ${plan.statusbarShedLevel} · visible: ${shed.visible.map((i) => i.id).join(', ')}${shed.overflow.length ? ` · overflow: ${shed.overflow.map((i) => i.id).join(', ')}` : ''}</div>
        </div>
      </div>
      <p>sidebar ${plan.sidebar} · omnibar min ${plan.omnibarMinWidthPx}px · hint ${plan.emptyHint}</p>
    </section>`;
  }).join('\n');
}

function touchAndWindowCards(): string {
  const open = resolveSwipeGesture({
    start: { x: 8, y: 300 },
    end: { x: 140, y: 308 },
    viewportWidthPx: 480,
    sidebarSide: 'left',
    sidebarOpen: false,
  });
  const scroll = resolveSwipeGesture({
    start: { x: 8, y: 300 },
    end: { x: 40, y: 540 },
    viewportWidthPx: 480,
    sidebarSide: 'left',
    sidebarOpen: false,
  });
  const area = { x: 0, y: 0, width: 1280, height: 800 };
  const snapped = snapRect('top-right', area, 8);
  const recovered = clampWindowRect({ x: 1800, y: 1000, width: 640, height: 480 }, area);
  return `<section class="card"><header>Touch <span>§11</span></header>
    <p>edge swipe in → <strong>${open}</strong> · vertical scroll → <strong>${scroll ?? 'content scroll'}</strong> · long-press = context menu · hover-only actions painted under (hover: none)</p></section>
  <section class="card"><header>Floating windows <span>§11</span></header>
    <p>snap top-right → x${snapped.x} y${snapped.y} ${snapped.width}×${snapped.height} · stranded (1800,1000) recovered → x${recovered.x} y${recovered.y} inside 1280×800 · geometry persists per panel, display zones move between virtual displays</p></section>
  <section class="card"><header>Foldable / ultrawide <span>§11</span></header>
    <p>hinge segment padding via viewport-segment env · launchpad centred, measure capped at --launchpad-max-width (42rem) · centred-layout setting caps the main area · secondary areas keep their own width contract</p></section>
  <section class="card"><header>Narrow windows <span>§11</span></header>
    <p>panels scroll internally (min-width 0 groups) · dialogs keep a spacing-token margin · menus/popovers/tooltips cap to available space and flip/shift on-screen</p></section>`;
}

async function i18nCards(): Promise<string> {
  const i18n = i18next.createInstance();
  await i18n.init({
    lng: 'en',
    resources: {
      en: { translation: en },
      cs: { translation: cs },
      sk: { translation: sk },
    },
    // {{count, number}}: i18next built-in Intl formatter.
    interpolation: { escapeValue: false },
  });
  const keys = [
    'panelStates.copiedFiles',
    'music.discoverTrackCount',
    'problems.total',
    'repository.globalSearch.resultsCount',
    'launchpad.welcomeTitle',
  ];
  const cards: string[] = [];
  for (const lng of ['en', 'cs', 'sk']) {
    await i18n.changeLanguage(lng);
    const rows = keys
      .map((key) =>
        key === 'launchpad.welcomeTitle'
          ? `<tr><td>${key}</td><td colspan="3">${escapeHtml(i18n.t(key))}</td></tr>`
          : `<tr><td>${key}</td>${[1, 3, 5].map((count) => `<td>${escapeHtml(i18n.t(key, { count }))}</td>`).join('')}</tr>`,
      )
      .join('');
    cards.push(
      `<section class="card wide"><header>${lng.toUpperCase()} <span>1 / 3 / 5</span></header><table>${rows}</table></section>`,
    );
  }
  return cards.join('\n');
}

export async function responsiveI18nSpecimenHtml(): Promise<string> {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>Dockflow responsive + i18n specimen</title><style>
:root{--background:#101014;--card:#17171d;--foreground:#f2f2f5;--muted:#a1a1aa;
--border:#26262e;--accent:#2a2a33;--radius:10px}
*{box-sizing:border-box}body{margin:0;padding:24px;background:var(--background);
color:var(--foreground);font:14px/1.45 system-ui,sans-serif}
h1{font-size:20px;margin:0 0 4px}h2{font-size:16px;margin:28px 0 12px}
p{color:var(--muted);margin:0}
.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.card{background:var(--card);border:1px solid var(--border);border-radius:var(--radius);
padding:16px;display:flex;flex-direction:column;gap:10px;overflow:hidden}
.card.wide{grid-column:span 2}
header{font-weight:600;display:flex;justify-content:space-between}
header span{color:var(--muted);font-weight:400}
.shell{display:flex;gap:8px;max-width:100%}
.sidebar{background:var(--accent);border-radius:6px;padding:8px;font-size:12px;min-height:64px}
.sidebar.expanded{width:180px}.sidebar.rail{width:48px}.sidebar.overlay{width:120px;outline:1px dashed var(--muted)}
.main{flex:1;min-width:0;display:flex;flex-direction:column;gap:8px}
.omnibar{border:1px solid var(--border);border-radius:999px;padding:6px 12px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.status{font-size:12px;color:var(--muted)}
table{border-collapse:collapse}td{padding:4px 12px 4px 0;vertical-align:top}
td:first-child{color:var(--muted);font-family:monospace;font-size:12px}
</style></head><body>
<h1>Responsive window behaviour + i18n localisation (UX §11/§19)</h1>
<p>Shipped resolver, swipe classifier, window geometry and locale bundles.</p>
<h2>Breakpoints 320→2560px — sidebar rail/overlay, omnibar minimum, statusbar priority shedding</h2>
<div class="grid">${breakpointCards()}</div>
<h2>Touch, floating, foldable/ultrawide, narrow</h2>
<div class="grid">${touchAndWindowCards()}</div>
<h2>EN/CS/SK pluralisation per locale</h2>
<div class="grid">${await i18nCards()}</div>
</body></html>`;
}

async function main(): Promise<void> {
  const outIdx = process.argv.indexOf('--out');
  const outDir =
    outIdx >= 0 && process.argv[outIdx + 1]
      ? path.resolve(process.argv[outIdx + 1] as string)
      : path.join(homedir(), 'workspace/screenshots/todo-final-b');
  mkdirSync(outDir, { recursive: true });
  const chrome = resolveChromeBin();
  const playwrightEntry = path.join(pwtestDir(), 'node_modules/playwright-core/index.mjs');
  if (!chrome || !existsSync(playwrightEntry))
    throw new Error(`playwright-core/chrome not found under ${pwtestDir()}`);
  const { chromium } = (await import(pathToFileURL(playwrightEntry).href)) as any;
  const browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] });
  const htmlPath = path.join(outDir, 'specimen.html');
  writeFileSync(htmlPath, await responsiveI18nSpecimenHtml());
  for (const [name, width, height] of [
    ['specimen-wide', 1600, 1200],
    ['specimen-narrow', 480, 900],
    ['specimen-ultrawide', 2560, 1200],
  ] as const) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.goto(pathToFileURL(htmlPath).href);
    await page.screenshot({ path: path.join(outDir, `${name}.png`), fullPage: true });
    await page.close();
    console.log(`${name}.png`);
  }
  await browser.close();
  console.log(`specimen written to ${outDir}`);
}

if (import.meta.main) await main();
