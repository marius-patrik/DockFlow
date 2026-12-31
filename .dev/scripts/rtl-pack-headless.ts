/**
 * Live RTL pack check, headless (language-pack plan §8.4): installs a
 * fixture Arabic pack into the real registry, applies it through
 * `applyHtmlDirection` (the same mechanism the i18n language-change
 * hook and settings apply call), renders converted chrome semantics
 * (trailing `ms-auto` action, search icon `start-2`/`ps-8`, aside
 * `border-e`, row label `text-start`) under the resulting `dir`, and
 * asserts the trailing action mirrors to the opposite physical edge
 * versus ltr. Screenshots land in the output dir (default
 * `.dev/screenshots/rtl-pack/`).
 *
 * Usage: bun .dev/scripts/rtl-pack-headless.ts [--out <dir>]
 */
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  installLanguagePack,
  loadLanguagePacks,
} from '../../packages/lib/src/language-pack/language-pack-registry';
import type { LanguagePack } from '../../packages/lib/src/language-pack/language-pack-types';
import { applyHtmlDirection } from '../../packages/lib/src/layout-direction/apply-html-direction';
import { pwtestDir } from './pwtest-dir';
import { resolveChromeBin } from './resolve-chrome-bin';

const FIXTURE_PACK: LanguagePack = {
  manifest: {
    name: 'dockflow-language-pack-ar',
    publisher: 'dockflow',
    version: '1.0.0',
    categories: ['Language Packs'],
    contributes: {
      localizations: [
        {
          languageId: 'ar',
          languageName: 'Arabic',
          localizedLanguageName: 'العربية',
          translations: [{ id: 'dockflow.dockflow', path: './translations/ar.i18n.json' }],
        },
      ],
    },
    dockflow: { localization: { formatVersion: 1, direction: 'rtl' } },
  },
  messages: { ar: { 'language.title': 'اللغة' } },
  messageFormat: 'vscode',
  source: 'rtl-pack-headless fixture',
  installedAt: 1,
  enabled: true,
};

function chromeHtml(dir: string, lang: string): string {
  return `<!doctype html><html lang="${lang}" dir="${dir}"><head><meta charset="utf-8">
<style>
  body{font-family:system-ui,sans-serif;margin:0;background:#111;color:#eee}
  .shell{display:flex;height:100vh}
  .aside{width:220px;border-inline-end:1px solid #444;padding:16px}
  .main{flex:1;padding:16px}
  .row{display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid #333}
  .trailing{margin-inline-start:auto;background:#2563eb;border:0;color:#fff;padding:6px 12px;border-radius:6px}
  .search{position:relative;margin:16px 0}
  .search .icon{position:absolute;inset-inline-start:8px;top:8px}
  .search input{width:320px;padding:8px;padding-inline-start:32px;background:#222;color:#eee;border:1px solid #444;border-radius:6px}
  .label{text-align:start}
</style></head><body><div class="shell">
  <aside class="aside"><h2>Dockflow</h2><p class="label">اللغة / Language</p></aside>
  <main class="main">
    <div class="search"><span class="icon">⌕</span><input value="search"></div>
    <div class="row"><span class="label">Row label</span><button class="trailing" id="trailing">Action</button></div>
    <div class="row"><span class="label">Second row</span><button class="trailing">Open</button></div>
  </main>
</div></body></html>`;
}

async function main(): Promise<void> {
  const outArg = process.argv.indexOf('--out');
  const outDir =
    (outArg >= 0 ? process.argv[outArg + 1] : undefined) ??
    path.join(import.meta.dir, '..', 'screenshots', 'rtl-pack');
  mkdirSync(outDir, { recursive: true });

  const store = new Map<string, string>();
  const storage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
  };
  installLanguagePack(FIXTURE_PACK, storage);
  const element = { lang: 'en', dir: 'ltr', dataset: {} as Record<string, string | undefined> };
  const rtl = applyHtmlDirection(element, 'ar', loadLanguagePacks(storage));
  if (rtl !== 'rtl' || element.dir !== 'rtl') throw new Error(`expected rtl, got ${element.dir}`);

  const pwtest = pwtestDir();
  const chrome = resolveChromeBin();
  const playwrightEntry = path.join(pwtest, 'node_modules/playwright-core/index.mjs');
  if (!chrome || !existsSync(playwrightEntry)) {
    console.error(`rtl-pack-headless: playwright-core/chrome not found under ${pwtest}`);
    process.exit(2);
  }
  // biome-ignore lint/suspicious/noExplicitAny: external tool, no repo types
  const { chromium } = (await import(pathToFileURL(playwrightEntry).href)) as any;
  const browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] });
  try {
    let ltrCentre = 0;
    let rtlCentre = 0;
    for (const [name, dir, lang] of [
      ['ltr', 'ltr', 'en'],
      ['rtl', element.dir, element.lang],
    ] as const) {
      const page = await browser.newPage({ viewport: { width: 1100, height: 520 } });
      await page.setContent(chromeHtml(dir, lang));
      const box = await page.locator('#trailing').boundingBox();
      if (!box) throw new Error(`trailing action not rendered under ${name}`);
      if (name === 'ltr') ltrCentre = box.x + box.width / 2;
      else rtlCentre = box.x + box.width / 2;
      const shot = path.join(outDir, `rtl-pack-${name}.png`);
      await page.screenshot({ path: shot });
      console.log(
        `rtl-pack-headless: ${name} dir=${dir} trailing centre x=${box.x + box.width / 2} screenshot ${shot}`,
      );
      await page.close();
    }
    if (!(rtlCentre < 550 && ltrCentre > 550)) {
      throw new Error(`trailing action did not mirror: ltr=${ltrCentre} rtl=${rtlCentre}`);
    }
    console.log('rtl-pack-headless: PASS installed ar pack -> dir=rtl, chrome mirrors');
  } finally {
    await browser.close();
  }
}

await main();
