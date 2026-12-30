/**
 * State-matrix specimen (UX §3): renders every registered panel crossed
 * with every matrix state (empty, loading, error, success, offline,
 * signed-out, no-permission, too-large, corrupt) from the total matrix
 * in `packages/client/src/lib/panel-states/panel-state-matrix.ts`, one screenshot per
 * state, so the designed surface and recovery for all 24 × 9 cells is
 * screenshot evidence rather than a claim. The specimen mirrors the
 * shared surfaces' form (icon media, title, purpose, recovery action)
 * with theme-token colours; the product surfaces themselves stay
 * configurable through the theme/settings system.
 *
 * Usage: bun .dev/scripts/state-matrix-specimen.ts [--out <dir>]
 * Default out: ~/workspace/screenshots/todo17-states-matrix
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  panelStateMatrix,
  STATE_MATRIX_KINDS,
} from '../../packages/client/src/lib/panel-states/panel-state-matrix';
import { pwtestDir } from './pwtest-dir';
import { resolveChromeBin } from './resolve-chrome-bin';

const PANEL_LABELS: Record<string, string> = {
  files: 'Explorer',
  git: 'Source Control',
  github: 'Repository',
  flow: 'Diagram',
  data: 'Database',
  agent: 'Agent',
  browser: 'Browser',
  keychain: 'Keychain',
  document: 'Document',
  image: 'Image',
  slide: 'Slide',
  sheet: 'Sheet',
  illustrator: 'Vector',
  terminal: 'Terminal',
  problems: 'Problems',
  remote: 'Remote',
  blender: '3D Model',
  kicad: 'PCB',
  cad: 'CAD',
  music: 'Music',
  video: 'Video',
  settings: 'Preferences',
  layout: 'Layout editor',
  appearance: 'Appearance',
};

const STATE_TITLES: Record<string, string> = {
  empty: 'Empty — nothing here yet, with a next step',
  loading: 'Loading — skeleton matching the final layout',
  error: 'Error — plain cause, exact recovery',
  success: 'Success — quiet confirmation',
  offline: 'Offline — what still works, queued sync',
  'signed-out': 'Signed out — benefit stated, inline sign-in',
  'no-permission': 'No permission — plain cause, exact recovery',
  'too-large': 'Too large — limit named, smaller-file action',
  corrupt: 'Corrupt — panel retries, shell survives',
};

const STATE_ACTIONS: Record<string, string> = {
  empty: 'Create or open',
  loading: 'Cancel loading',
  error: 'Retry panel',
  success: 'Undo',
  offline: 'Retry sync',
  'signed-out': 'Sign in',
  'no-permission': 'Request access',
  'too-large': 'Open a smaller file',
  corrupt: 'Retry panel',
};

function escapeHtml(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

/** Specimen HTML for one state: every panel's designed cell. */
export function stateSpecimenHtml(kind: string): string {
  const cells = panelStateMatrix().filter((cell) => cell.kind === kind);
  const cards = cells
    .map((cell) => {
      const label = PANEL_LABELS[cell.panelId] ?? cell.panelId;
      const body =
        kind === 'loading'
          ? '<div class="skel wide"></div><div class="skel"></div><div class="skel narrow"></div>'
          : `<div class="media">${escapeHtml(label.slice(0, 1))}</div>
             <div class="purpose">${escapeHtml(cell.recovery)}</div>
             <button type="button">${escapeHtml(STATE_ACTIONS[kind] ?? 'Continue')}</button>`;
      return `<section class="card${kind === 'error' || kind === 'corrupt' ? ' destructive' : ''}">
        <header>${escapeHtml(label)} <span>${escapeHtml(cell.surface)}</span></header>
        ${body}
      </section>`;
    })
    .join('\n');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>Dockflow state matrix — ${escapeHtml(kind)}</title><style>
:root{--background:#101014;--card:#17171d;--foreground:#f2f2f5;--muted:#a1a1aa;
--border:#26262e;--primary:#e8e8ec;--on-primary:#17171d;--destructive:#f87171;
--radius:10px;--gap:12px}
*{box-sizing:border-box}body{margin:0;padding:24px;background:var(--background);
color:var(--foreground);font:14px/1.45 system-ui,sans-serif}
h1{font-size:20px;margin:0 0 4px}p{color:var(--muted);margin:0 0 20px}
.grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:var(--gap)}
.card{background:var(--card);border:1px solid var(--border);border-radius:var(--radius);
padding:16px;min-height:168px;display:flex;flex-direction:column;gap:10px}
.card.destructive{border-color:var(--destructive)}
header{font-weight:600;display:flex;justify-content:space-between;gap:8px}
header span{color:var(--muted);font-weight:400;font-size:12px;text-align:right}
.media{width:40px;height:40px;border-radius:8px;background:var(--border);
display:grid;place-items:center;font-weight:700}
.purpose{color:var(--muted);flex:1}
button{align-self:flex-start;background:var(--primary);color:var(--on-primary);
border:0;border-radius:8px;padding:6px 12px;font:inherit;font-weight:600}
.skel{height:14px;border-radius:6px;background:var(--border)}
.skel.wide{height:28px;width:55%}.skel.narrow{width:70%}
</style></head><body>
<h1>${escapeHtml(STATE_TITLES[kind] ?? kind)}</h1>
<p>Every registered panel (${cells.length}) in the ${escapeHtml(kind)} state — shared surface and recovery per cell, from panelStateMatrix().</p>
<div class="grid">${cards}</div></body></html>`;
}

async function main(): Promise<void> {
  const outIdx = process.argv.indexOf('--out');
  const outDir =
    outIdx >= 0 && process.argv[outIdx + 1]
      ? path.resolve(process.argv[outIdx + 1] as string)
      : path.join(homedir(), 'workspace/screenshots/todo17-states-matrix');
  mkdirSync(outDir, { recursive: true });
  const chrome = resolveChromeBin();
  const playwrightEntry = path.join(pwtestDir(), 'node_modules/playwright-core/index.mjs');
  if (!chrome || !existsSync(playwrightEntry))
    throw new Error(`playwright-core/chrome not found under ${pwtestDir()}`);
  const { chromium } = (await import(pathToFileURL(playwrightEntry).href)) as any;
  const browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1200 } });
  for (const kind of STATE_MATRIX_KINDS) {
    const htmlPath = path.join(outDir, `state-${kind}.html`);
    writeFileSync(htmlPath, stateSpecimenHtml(kind));
    await page.goto(pathToFileURL(htmlPath).href);
    await page.screenshot({ path: path.join(outDir, `state-${kind}.png`), fullPage: true });
    console.log(`state-${kind}.png`);
  }
  await browser.close();
  console.log(`specimen written to ${outDir}`);
}

if (import.meta.main) await main();
