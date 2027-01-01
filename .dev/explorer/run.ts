/**
 * Explorer CLI (issue #1735, integration unit): `bun run test:explorer`.
 *
 * Default: one panel/profile/data-class cell explored live to a
 * frontier-empty certificate or a named remainder. `EXPLORER_FULL=1`
 * explores the full panel x profile x data-class space, sliced by
 * `EXPLORER_SHARD=i/n` (CI matrix jobs are the work-stealing queue:
 * more, smaller jobs than runners, pulled as runners free up).
 * Within a shard, cells are claimed from the frontier queue by
 * parallel workers that steal from each other.
 *
 * Exit code is nonzero on any oracle finding, any remainder, any
 * unseedable data class, or a missing browser/server — green means
 * the cells actually ran frontier-empty. Client-smoke stays the
 * gate until a full-space run is proven; this runner does not
 * replace it yet.
 *
 * Target: DOCKFLOW_URL (default http://127.0.0.1:5173/), test
 * account only. Sandbox restore uses DATABASE_URL (disposable CI
 * database) when set; without it, restore is page reload + storage
 * state and the report says so.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { E2E_EMAIL, E2E_PASSWORD } from '../scripts/e2e-account';
import { E2E_PANELS } from '../scripts/e2e-panels';
import { pwtestDir } from '../scripts/pwtest-dir';
import { resolveChromeBin } from '../scripts/resolve-chrome-bin';
import { parseAriaSnapshot } from './aria-snapshot';
import { exploreLiveCell, type LivePageDriver } from './live';
import { evaluateOracle } from './oracle';
import {
  attachOracleCapture,
  FrontierQueue,
  flattenA11yTree,
  type SandboxSnapshotter,
  type ShardCell,
} from './runner';
import { createServerSandbox } from './sandbox-server';
import { explorerCells, explorerShards, parseShardSelector } from './space';
import type { AbstractState } from './state';

const url = process.env.DOCKFLOW_URL ?? 'http://127.0.0.1:5173/';
const full = process.env.EXPLORER_FULL === '1';
const shard = parseShardSelector(process.env.EXPLORER_SHARD);
const maxExpanded = process.env.EXPLORER_MAX_EXPANDED
  ? Number(process.env.EXPLORER_MAX_EXPANDED)
  : undefined;
const reportPath =
  process.env.EXPLORER_REPORT ?? path.join(tmpdir(), 'dockflow-explorer-report.json');

const cells: ShardCell[] = full
  ? shard
    ? (explorerShards(shard.count)[shard.index]?.cells ?? [])
    : explorerCells()
  : [
      {
        panel: process.env.EXPLORER_PANEL ?? 'problems',
        profile: process.env.EXPLORER_PROFILE ?? 'dockflow',
        dataClass: process.env.EXPLORER_DATA_CLASS ?? 'empty',
      },
    ];
if (cells.length === 0) throw new Error('explorer: shard selected no cells');

const pwtest = pwtestDir();
const chrome = resolveChromeBin();
const playwrightEntry = path.join(pwtest, 'node_modules/playwright-core/index.mjs');
if (!chrome || !existsSync(playwrightEntry)) {
  console.error(`explorer: playwright-core/chrome not found under ${pwtest}`);
  process.exit(2);
}
// playwright-core is an external test tool, not a repo dependency.
// biome-ignore lint/suspicious/noExplicitAny: external tool, no repo types
const { chromium } = (await import(pathToFileURL(playwrightEntry).href)) as any;
const cleanEnv = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !/proxy/i.test(key)),
);
const browser = await chromium.launch({
  executablePath: chrome,
  env: cleanEnv,
  args: ['--no-sandbox'],
});

interface CellReport {
  cell: ShardCell;
  certificate: unknown;
  findings: unknown[];
  skippedCount: number;
  error?: string;
}
const reports: CellReport[] = [];
let failed = false;

async function runCell(cell: ShardCell): Promise<void> {
  if (cell.dataClass !== 'empty' && cell.dataClass !== 'seeded') {
    // Seeding generated-files/git-states is named, never silently
    // downgraded to empty: a green full run must mean seeded.
    reports.push({
      cell,
      certificate: null,
      findings: [],
      skippedCount: 0,
      error: `data class "${cell.dataClass}" seeding not implemented yet`,
    });
    failed = true;
    return;
  }
  const context = await browser.newContext({
    viewport: { width: 1600, height: 1000 },
    ignoreHTTPSErrors: true,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  page.on('dialog', (dialog: { dismiss: () => Promise<void> }) => dialog.dismiss());
  const capture = attachOracleCapture(page);
  await page.addInitScript(() => {
    localStorage.setItem('dockflow.remote-servers.startup-dismissed.v1', '1');
  });

  const signIn = async (): Promise<void> => {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 180_000 });
    await page.waitForTimeout(2_000);
    const email = page.locator('#auth-email');
    if (!(await email.isVisible().catch(() => false))) {
      const button = page.locator('button', { hasText: /^Sign in$/ }).first();
      if ((await button.count().catch(() => 0)) > 0) {
        await button.evaluate((el: HTMLElement) => el.click()).catch(() => undefined);
        await email.waitFor({ timeout: 15_000 }).catch(() => undefined);
      }
    }
    if (await email.isVisible().catch(() => false)) {
      await email.fill(E2E_EMAIL);
      await page.locator('#auth-password').fill(E2E_PASSWORD);
      await page.locator('#auth-password').press('Enter');
      await email.waitFor({ state: 'hidden', timeout: 30_000 }).catch(() => undefined);
    }
    await page.waitForTimeout(1_000);
  };

  const panelTitle = E2E_PANELS.find((panel) => panel.id === cell.panel)?.title ?? cell.panel;
  const driver: LivePageDriver = {
    async openCell() {
      await signIn();
      const button = page.getByRole('button', { name: panelTitle, exact: true }).first();
      if ((await button.count().catch(() => 0)) > 0) {
        await button.evaluate((el: HTMLElement) => el.click()).catch(() => undefined);
      } else {
        await page.keyboard.press('Control+k').catch(() => undefined);
        const input = page.locator('[data-slot="command-input"]').first();
        if (
          await input
            .waitFor({ state: 'visible', timeout: 15_000 })
            .then(() => true)
            .catch(() => false)
        ) {
          await input.fill(`Open ${panelTitle}`).catch(() => undefined);
          await page.waitForTimeout(500);
          await page.keyboard.press('Enter').catch(() => undefined);
        }
      }
      await page.waitForTimeout(1_500);
    },
    async a11yTree() {
      // Scope derivation to the panel subtree when present: shell
      // actions are a separate cell, not this cell's frontier.
      const scoped = page.locator(`[data-panel-id="${cell.panel}"]`).first();
      const target = (await scoped.count().catch(() => 0)) > 0 ? scoped : page.locator('body');
      return flattenA11yTree(parseAriaSnapshot(await target.ariaSnapshot()));
    },
    async perform(action) {
      const scoped = page.locator(`[data-panel-id="${cell.panel}"]`).first();
      const root = (await scoped.count().catch(() => 0)) > 0 ? scoped : page;
      const locator = root
        .getByRole(action.role, { name: action.name || undefined })
        .nth(action.nth);
      if (action.kind === 'click')
        await locator.evaluate((el: HTMLElement) => el.click()).catch(() => undefined);
      else if (action.kind === 'fill')
        await locator.fill(action.fillValue ?? '').catch(() => undefined);
      else await locator.press(action.key ?? 'ArrowRight').catch(() => undefined);
      await page.waitForTimeout(400);
    },
    async abstractState(): Promise<AbstractState> {
      const live = await page
        .evaluate(() => {
          const dialogs = [...document.querySelectorAll('[role="dialog"],[role="menu"]')]
            .filter((el) => (el as HTMLElement).offsetParent !== null)
            .map((el) => el.getAttribute('aria-label') ?? el.getAttribute('role') ?? 'dialog');
          const active = document.activeElement as HTMLElement | null;
          const focus =
            active && active !== document.body
              ? (active.getAttribute('role') ?? active.tagName.toLowerCase())
              : null;
          return { dialogs, focus };
        })
        .catch(() => ({ dialogs: [] as string[], focus: null as string | null }));
      return {
        panel: cell.panel,
        profile: cell.profile,
        contextKeys: {},
        dialogStack: live.dialogs,
        focus: live.focus,
        selection: [],
        dataClass: cell.dataClass,
        settingsClass: 'default',
        viewport: { width: 1600, height: 1000 },
      };
    },
    drainFindings() {
      return evaluateOracle(capture.drain(), { environment: 'sandbox' }).findings;
    },
  };

  const snapshotDir = path.join(tmpdir(), `dockflow-explorer-${process.pid}-${cell.panel}`);
  mkdirSync(snapshotDir, { recursive: true });
  const sandbox: SandboxSnapshotter = process.env.DATABASE_URL
    ? createServerSandbox({
        databaseUrl: process.env.DATABASE_URL,
        snapshotDir,
        healthUrl: new URL('/api/health', url).toString(),
        storageState: {
          capture: () => context.storageState(),
          restore: async () => {
            await page.goto(url, { waitUntil: 'domcontentloaded' }).catch(() => undefined);
          },
        },
      })
    : {
        snapshot: async (label) => ({ id: 'page', label, createdAt: Date.now() }),
        restore: async () => {
          await page.goto(url, { waitUntil: 'domcontentloaded' }).catch(() => undefined);
        },
        discard: async () => undefined,
        verify: async () => true,
      };

  try {
    await driver.openCell(cell);
    const snapshot = await sandbox.snapshot(`${cell.panel}/${cell.profile}/${cell.dataClass}`);
    const exploration = await exploreLiveCell(driver, sandbox, snapshot, cell, {
      ...(maxExpanded !== undefined ? { maxExpanded } : {}),
      fillValues: { textbox: 'explorer', searchbox: 'explorer', spinbutton: '1' },
    });
    await sandbox.discard(snapshot);
    reports.push({
      cell,
      certificate: exploration.certificate,
      findings: [...exploration.findings],
      skippedCount: exploration.skipped.length,
    });
    if (exploration.certificate.kind !== 'frontier-empty' || exploration.findings.length > 0)
      failed = true;
    console.log(
      `explorer: ${cell.panel}/${cell.profile}/${cell.dataClass} ${exploration.certificate.kind} ` +
        `visited=${exploration.result.visitedCount} transitions=${exploration.result.transitions.length} ` +
        `findings=${exploration.findings.length}`,
    );
  } catch (error) {
    failed = true;
    reports.push({ cell, certificate: null, findings: [], skippedCount: 0, error: String(error) });
    console.error(`explorer: ${cell.panel} failed: ${String(error)}`);
  } finally {
    await context.close().catch(() => undefined);
  }
}

// Work-stealing within the shard: workers claim cells from the
// frontier queue; an idle worker steals from the busiest deque.
const workerCount = Math.max(1, Math.min(4, cells.length));
const queue = new FrontierQueue<ShardCell>();
cells.forEach((cell, index) => {
  const key = `${cell.panel}/${cell.profile}/${cell.dataClass}`;
  queue.enqueue(
    { id: key, cellKey: key, depth: 0, payload: cell },
    `worker-${index % workerCount}`,
  );
});
const workers = Array.from({ length: workerCount }, async (_, index) => {
  const worker = `worker-${index}`;
  for (;;) {
    const item = queue.claim(worker);
    if (!item) {
      if (queue.accounting().empty) return;
      await new Promise((resolve) => setTimeout(resolve, 50));
      continue;
    }
    await runCell(item.payload);
    queue.complete(item.id);
  }
});
await Promise.all(workers);
await browser.close().catch(() => undefined);

writeFileSync(
  reportPath,
  JSON.stringify(
    { url, full, shard, sandboxDatabase: Boolean(process.env.DATABASE_URL), reports },
    null,
    2,
  ),
);
console.log(`explorer: report ${reportPath} cells=${reports.length} failed=${failed}`);
process.exit(failed ? 1 : 0);
