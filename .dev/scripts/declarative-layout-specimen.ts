/**
 * Declarative layout + VS Code settings specimen (PLAN rows
 * 41/43/45): renders the whole-shell layout.json tree through the
 * real renderer style/id libs, the edit-mode catalogue (panels as
 * `panel:<id>`), and a VS Code settings.json export sample from
 * the real serializer, then screenshots the page. Specimen, not
 * the live client: product surfaces stay configurable through
 * the layout document and settings system.
 *
 * Usage: bun .dev/scripts/declarative-layout-specimen.ts [--out <dir>]
 * Default out: ~/workspace/screenshots/zerg-g
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { addLayoutElement } from '../../packages/client/src/lib/declarative-layout/add-layout-element';
import { layoutElementCatalogue } from '../../packages/client/src/lib/declarative-layout/layout-element-catalogue';
import { layoutNodeId } from '../../packages/client/src/lib/declarative-layout/layout-node-id';
import type { LayoutNode } from '../../packages/client/src/lib/declarative-layout/types';
import { wholeShellLayoutDocument } from '../../packages/client/src/lib/declarative-layout/whole-shell-layout-document';
import { parseVscodeSettings } from '../../packages/client/src/lib/import-migrate/parse-vscode-settings';
import { serializeVscodeSettings } from '../../packages/client/src/lib/import-migrate/serialize-vscode-settings';
import { PANEL_IDS } from '../../packages/client/src/lib/layout/panel-ids';
import { defaultShellLayout } from '../../packages/client/src/lib/shell-layout';
import { layoutNodeStyle } from '../../packages/lib/src/declarative-layout/layout-node-style';
import { addLayoutElement } from '../../plugins/layout/functions/declarative-layout/edit-layout-document';
import { layoutElementCatalogue } from '../../plugins/layout/functions/declarative-layout/layout-element-catalogue';
import { pwtestDir } from './pwtest-dir';
import { resolveChromeBin } from './resolve-chrome-bin';

function escapeHtml(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function nodeHtml(node: LayoutNode, nodePath: string, labels: Map<string, string>): string {
  const id = layoutNodeId(node, nodePath);
  const style = Object.entries(layoutNodeStyle(node))
    .map(([key, value]) => `${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}:${value}`)
    .join(';');
  if ('element' in node) {
    return `<div class="node element" data-node="${escapeHtml(id)}" style="${escapeHtml(style)}">
      <span class="badge">${escapeHtml(labels.get(node.element) ?? node.element)}</span>
      <span class="muted">${escapeHtml(node.element)}</span></div>`;
  }
  if ('windowArea' in node) {
    return `<div class="node window" data-node="${escapeHtml(id)}" style="${escapeHtml(style)}">Window area (tabs)</div>`;
  }
  const kids =
    'children' in node
      ? node.children
          .map((child, i) => nodeHtml(child, `${nodePath}.children[${i}]`, labels))
          .join('')
      : node.panes
          .map((pane, i) => nodeHtml(pane.node, `${nodePath}.panes[${i}].node`, labels))
          .join('');
  const kind = 'container' in node ? node.container : `split ${node.split}`;
  return `<div class="node box" data-node="${escapeHtml(id)}" style="${escapeHtml(style)}">
    <span class="tag">${escapeHtml(id)} · ${escapeHtml(kind)}</span>${kids}</div>`;
}

/** Specimen HTML: tree, catalogue and settings export on one page. */
export function declarativeLayoutSpecimenHtml(): string {
  const catalogue = layoutElementCatalogue(PANEL_IDS);
  const labels = new Map(catalogue.map((entry) => [entry.elementId, entry.label]));
  const seeded = wholeShellLayoutDocument(defaultShellLayout(), {
    sidebarPosition: 'right',
    sidebarWidth: 300,
    pinnedPlacement: 'activity-bar',
  });
  const edited = addLayoutElement(seeded, 'overlay-layer', 'panel:agent');
  const imported = parseVscodeSettings(
    JSON.stringify({
      'editor.fontSize': 15,
      'editor.minimap.enabled': false,
      'someExtension.setting': true,
      '[typescript]': { 'editor.tabSize': 2 },
    }),
    {},
  );
  const exported = serializeVscodeSettings(
    { ...imported?.patch, 'appearance.sidebarWidth': 320 },
    { preserved: imported?.preserved },
  );
  const chips = catalogue
    .map((entry) => `<span class="badge">${escapeHtml(entry.elementId)}</span>`)
    .join(' ');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>Dockflow declarative layout specimen</title><style>
:root{--background:#101014;--card:#17171d;--foreground:#f2f2f5;--muted:#a1a1aa;
--border:#2a2a33;--accent:#26262f;--radius:10px;--shell-spacing:6px}
*{box-sizing:border-box}body{margin:0;padding:24px;background:var(--background);
color:var(--foreground);font:14px/1.45 system-ui,sans-serif}
h1{font-size:20px;margin:0 0 4px}h2{font-size:13px;text-transform:uppercase;
letter-spacing:.06em;color:var(--muted);margin:0 0 8px}
p{color:var(--muted);margin:0 0 16px}.grid{display:grid;grid-template-columns:3fr 2fr;gap:16px}
section{background:var(--card);border:1px solid var(--border);border-radius:var(--radius);padding:16px}
.node{border:1px dashed var(--border);border-radius:8px;padding:14px 8px 8px;position:relative;min-width:0;overflow:hidden}
.tag{position:absolute;top:0;left:0;background:var(--accent);border-radius:0 0 6px 0;
padding:0 6px;font-size:10px;color:var(--muted)}
.element{display:flex;gap:6px;align-items:center;padding:6px 8px;border-style:solid;overflow:hidden;flex:1 1 84px;min-width:84px}
.node{flex-wrap:wrap}
.element .badge{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.window{display:grid;place-items:center;color:var(--muted);font-style:italic;min-height:72px}
.badge{background:var(--accent);border-radius:999px;padding:1px 8px;font-size:11px}
.muted{color:var(--muted);font-size:11px}
pre{background:var(--accent);border-radius:8px;padding:12px;overflow:auto;font-size:12px}
</style></head><body>
<h1>Declarative layout &amp; VS Code settings specimen</h1>
<p>Specimen (not the live client) — the whole-shell tree, catalogue and export
come from the real libs; a panel:agent element was added to the overlay layer
by the edit-mode operation.</p>
<div class="grid">
<section><h2>layout.json tree — renderer</h2>${nodeHtml(edited.root, '$.root', labels)}</section>
<div>
<section><h2>settings.json — export</h2><pre>${escapeHtml(exported.text)}</pre>
<p class="muted">${exported.exported.length} VS Code keys ·
${exported.dockflowNamespaced.length} dockflow.* ·
${exported.preserved.length} preserved verbatim</p></section>
<section style="margin-top:16px"><h2>Edit-mode catalogue (${catalogue.length})</h2>${chips}</section>
</div></div></body></html>`;
}

async function main(): Promise<void> {
  const outIdx = process.argv.indexOf('--out');
  const outDir =
    outIdx >= 0 && process.argv[outIdx + 1]
      ? path.resolve(process.argv[outIdx + 1] as string)
      : path.join(homedir(), 'workspace/screenshots/zerg-g');
  mkdirSync(outDir, { recursive: true });
  const chrome = resolveChromeBin();
  const playwrightEntry = path.join(pwtestDir(), 'node_modules/playwright-core/index.mjs');
  if (!chrome || !existsSync(playwrightEntry))
    throw new Error(`playwright-core/chrome not found under ${pwtestDir()}`);
  const { chromium } = (await import(pathToFileURL(playwrightEntry).href)) as any;
  const browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] });
  const htmlPath = path.join(outDir, 'specimen.html');
  writeFileSync(htmlPath, declarativeLayoutSpecimenHtml());
  const page = await browser.newPage({ viewport: { width: 1500, height: 1100 } });
  await page.goto(pathToFileURL(htmlPath).href);
  const nodes = await page.evaluate(() => document.querySelectorAll('[data-node]').length);
  if (nodes < 20) throw new Error(`specimen rendered only ${nodes} layout nodes`);
  await page.screenshot({ path: path.join(outDir, 'specimen.png'), fullPage: true });
  console.log(`specimen.png nodes=${nodes}`);
  await browser.close();
  console.log(`specimen written to ${outDir}`);
}

if (import.meta.main) await main();
