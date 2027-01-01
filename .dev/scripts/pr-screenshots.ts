/**
 * UI screenshots (2026-12-28: "setup something so prs can get
 * screenshots"): CI captures the client surfaces a change actually
 * touched — on a PR and on every direct `dev` landing push, since
 * slices land by direct push and never open a PR — so visual review
 * never depends on an agent remembering to attach evidence, and the
 * owner reviews judgement calls, not click-through error hunting.
 *
 * Mechanism (.github/workflows/pr-screenshots.yml, non-required so
 * it never blocks landing):
 *   1. --plan maps the changed files (PR base...head, or the landing
 *      push's before...after) to client surfaces
 *      (pure, unit-tested below). No UI surface => job skips the
 *      expensive client setup entirely. Behind-base heads skip too:
 *      screenshots of a stale tree would mislead.
 *   2. Capture signs in with the e2e test account (never a real user's
 *      credentials) against the CI client, opens each surface as a
 *      user would, screenshots it, and records per-surface console
 *      errors into manifest.json.
 *   3. PNGs upload as a workflow artifact always. The canonical
 *      screenshot of each captured surface — exactly one per
 *      surface at `.dev/screenshots/<surface-id>.png` in the repo
 *      (screenshot-canonical.ts, gated by screenshots-gate.ts) —
 *      is replaced in place on the PR branch (same-repo PRs, with
 *      an upserted inline-image comment) or on `dev` (landing
 *      push, inline images in the run's step summary). There is
 *      no separate screenshots branch and no archive: the old
 *      capture is replaced, never accumulated. A surface with no
 *      canonical screenshot yet is always planned, so the set
 *      completes itself. Fork PRs get the artifact only — their
 *      token cannot write here.
 *
 * Local: bun .dev/scripts/pr-screenshots.ts --base origin/dev --head HEAD
 *        bun .dev/scripts/pr-screenshots.ts --plan --files changed.txt
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { E2E_EMAIL, E2E_PASSWORD } from './e2e-account';
import { E2E_PANELS } from './e2e-panels';
import { uploadCaptures } from './pr-screenshots-upload-captures';
import { pwtestDir } from './pwtest-dir';
import { resolveChromeBin } from './resolve-chrome-bin';
import { resolveDiffBase } from './resolve-diff-base';
import { existingCanonicalScreenshotIds } from './screenshot-canonical';
import { screenshotComment } from './screenshot-comment';
import { screenshotSummary } from './screenshot-summary';
import { seedCoachMarksSeen } from './seed-coach-marks-seen';

export interface ScreenshotSurface {
  id: string;
  /** User-visible panel/button label used to open it; null = shell. */
  label: string | null;
  aliases: string[];
  /** DOM selector for surfaces whose opener carries no label
   * (problems: the unlabelled status-bar count button). */
  selector?: string;
}

/** Registry order is capture/comment order; shell always first. */
export const SCREENSHOT_SURFACES: ScreenshotSurface[] = [
  { id: 'shell', label: null, aliases: [] },
  { id: 'explorer', label: 'Explorer', aliases: ['Files'] },
  { id: 'source-control', label: 'Source Control', aliases: [] },
  { id: 'repository', label: 'Repository', aliases: ['GitHub'] },
  { id: 'diagram', label: 'Diagram', aliases: ['Diagrams'] },
  { id: 'database', label: 'Database', aliases: [] },
  { id: 'agent', label: 'Agent', aliases: ['Chat'] },
  { id: 'browser', label: 'Browser', aliases: [] },
  { id: 'keychain', label: 'Keychain', aliases: [] },
  { id: 'document', label: 'Document', aliases: [] },
  { id: 'code', label: 'Code', aliases: [] },
  { id: 'image', label: 'Image', aliases: [] },
  { id: 'slide', label: 'Slide', aliases: [] },
  { id: 'sheet', label: 'Sheet', aliases: [] },
  { id: 'vector', label: 'Vector', aliases: ['Illustrator'] },
  { id: 'terminal', label: 'Terminal', aliases: [] },
  {
    id: 'problems',
    label: 'Problems',
    aliases: [],
    selector: 'button:has(svg.lucide-circle-alert)',
  },
  { id: 'remote', label: 'Remote', aliases: [] },
  { id: 'blender', label: '3D', aliases: ['3D Model', 'Blender'] },
  { id: 'pcb', label: 'PCB', aliases: ['KiCad', 'Kicad'] },
  { id: 'cad', label: 'CAD', aliases: [] },
  { id: 'music', label: 'Music', aliases: [] },
  { id: 'video', label: 'Video', aliases: [] },
  // One Settings app: Appearance and the Layout editor are views
  // inside Preferences, captured through that one surface.
  { id: 'preferences', label: 'Preferences', aliases: ['Settings', 'Appearance', 'Layout editor'] },
];

export const MAX_SURFACES = 6;

/** The e2e panel a screenshot surface must actually render. */
export function surfacePanel(surface: ScreenshotSurface) {
  if (!surface.label) return undefined;
  const names = [surface.label, ...surface.aliases];
  return E2E_PANELS.find((panel) => names.includes(panel.title));
}
/**
 * Exact text only (same fix as e2e-flow.ts): the statusbar's
 * "sign in for git" contains "Sign in" as a case-insensitive
 * substring and opens no auth dialog, so a substring locator clicks
 * it and capture dies with "auth dialog did not open".
 */
export const SIGN_IN_BUTTON_TEXT = /^Sign in$/;
export const COMMENT_MARKER = '<!-- dockflow-pr-screenshots -->';
/**
 * The Agent surface's composer toolbar (#1851): the model picker only
 * renders inside a model conversation, so opening the panel alone
 * (empty state, or the pinned Assistant) leaves the selector and the
 * gateway status out of frame. Capture opens a model conversation
 * first and requires the picker — its trigger aria-label is
 * `Model: <selected model>` — before the screenshot counts.
 */
export const AGENT_MODEL_PICKER_SELECTOR = '[aria-label^="Model:"]';
export const AGENT_NEW_CONVERSATION_LABEL = 'New agent';

/**
 * Path-prefix rules: first match wins per file. Panel areas map to
 * their panel; shell/theme/design-system changes map to shell (plus
 * Preferences where the change is appearance-owned); everything else
 * under packages/client/src/components is a shell surface. Server/db/.dev/scripts/.dev/tests/
 * docs map to nothing — except this mechanism's own files, which map
 * to shell so the PR that changes screenshot capture proves itself;
 * this file also maps to agent, whose capture opens a model
 * conversation so the composer toolbar is in frame (#1851).
 */
export const RULES: { prefix: string; surfaces: string[] }[] = [
  { prefix: '.github/workflows/pr-screenshots.yml', surfaces: ['shell'] },
  { prefix: '.dev/scripts/pr-screenshots.ts', surfaces: ['shell', 'agent'] },
  { prefix: '.dev/scripts/screenshot-', surfaces: ['shell'] },
  { prefix: '.dev/scripts/screenshots-gate.ts', surfaces: ['shell'] },
  { prefix: 'plugins/appearance/', surfaces: ['preferences'] },
  { prefix: 'plugins/preferences/components/SettingsPanel', surfaces: ['preferences'] },
  { prefix: 'plugins/explorer/components/FileExplorerPanel', surfaces: ['explorer'] },
  { prefix: 'plugins/forge/components/GitHubPanel', surfaces: ['repository'] },
  { prefix: 'plugins/git/components/GitPanel', surfaces: ['source-control'] },
  { prefix: 'packages/client/src/panels/DatabasePanel', surfaces: ['database'] },
  { prefix: 'packages/client/src/panels/ChatPanel', surfaces: ['agent'] },
  { prefix: 'packages/client/src/panels/AgentPanel', surfaces: ['agent'] },
  { prefix: 'packages/client/src/panels/BrowserPanel', surfaces: ['browser'] },
  { prefix: 'packages/client/src/panels/DocumentPanel', surfaces: ['document'] },
  { prefix: 'plugins/image/components/ImagePanel', surfaces: ['image'] },
  { prefix: 'plugins/agent/components/AgentPanel', surfaces: ['agent'] },
  { prefix: 'plugins/browser/components/BrowserPanel', surfaces: ['browser'] },
  { prefix: 'plugins/document/components/DocumentPanel', surfaces: ['document'] },
  { prefix: 'plugins/image/components/ImagePanel', surfaces: ['image'] },
  { prefix: 'plugins/slide/components/SlidePanel', surfaces: ['slide'] },
  { prefix: 'plugins/sheet/components/SheetPanel', surfaces: ['sheet'] },
  { prefix: 'plugins/vector/components/IllustratorPanel', surfaces: ['vector'] },
  { prefix: 'plugins/terminal/components/TerminalPanel', surfaces: ['terminal'] },
  { prefix: 'plugins/code/components/ProblemsPanel', surfaces: ['problems'] },
  { prefix: 'plugins/remote/components/RemotePanel', surfaces: ['remote'] },
  { prefix: 'plugins/3d/components/BlenderPanel', surfaces: ['blender'] },
  { prefix: 'plugins/pcb/components/KicadPanel', surfaces: ['pcb'] },
  { prefix: 'plugins/cad/components/CadPanel', surfaces: ['cad'] },
  { prefix: 'packages/client/src/panels/MusicPanel', surfaces: ['music'] },
  { prefix: 'packages/client/src/panels/VideoPanel', surfaces: ['video'] },
  { prefix: 'packages/client/src/panels/EditorPanel', surfaces: ['explorer'] },
  { prefix: 'plugins/explorer/components/SearchEditorPanel', surfaces: ['explorer'] },
  { prefix: 'plugins/preferences/components/', surfaces: ['preferences'] },
  { prefix: 'plugins/forge/components/github/', surfaces: ['repository'] },
  { prefix: 'plugins/document/components/document/', surfaces: ['document'] },
  { prefix: 'plugins/keychain/components/', surfaces: ['keychain'] },
  { prefix: 'packages/client/src/components/music/', surfaces: ['music'] },
  { prefix: 'packages/client/src/components/video/', surfaces: ['video'] },
  { prefix: 'packages/client/src/components/cad/', surfaces: ['cad'] },
  { prefix: 'packages/client/src/components/kicad/', surfaces: ['pcb'] },
  { prefix: 'plugins/vector/', surfaces: ['vector'] },
  { prefix: 'plugins/image/', surfaces: ['image'] },
  { prefix: 'plugins/cad/components/cad/', surfaces: ['cad'] },
  { prefix: 'plugins/pcb/components/', surfaces: ['pcb'] },
  { prefix: 'plugins/vector/components/illustrator/', surfaces: ['vector'] },
  { prefix: 'plugins/image/components/image/', surfaces: ['image'] },
  { prefix: 'plugins/sheet/components/sheet/', surfaces: ['sheet'] },
  { prefix: 'plugins/slide/components/slide/', surfaces: ['slide'] },
  { prefix: 'packages/client/src/components/database/', surfaces: ['database'] },
  { prefix: 'plugins/browser/components/browser/', surfaces: ['browser'] },
  { prefix: 'plugins/agent/components/agent/', surfaces: ['agent'] },
  { prefix: 'packages/client/src/components/terminal/', surfaces: ['terminal'] },
  { prefix: 'packages/client/src/components/explorer/', surfaces: ['explorer'] },
  { prefix: 'packages/client/src/components/remote/', surfaces: ['remote'] },
  { prefix: 'plugins/3d/components/', surfaces: ['blender'] },
  { prefix: 'packages/client/src/lib/music/', surfaces: ['music'] },
  { prefix: 'packages/client/src/lib/video/', surfaces: ['video'] },
  { prefix: 'plugins/pcb/functions/', surfaces: ['pcb'] },
  { prefix: 'plugins/keychain/functions/', surfaces: ['keychain'] },
  { prefix: 'plugins/vector/functions/', surfaces: ['vector'] },
  { prefix: 'plugins/diagram/', surfaces: ['diagram'] },
  { prefix: 'plugins/layout/', surfaces: ['preferences'] },
  { prefix: 'plugins/document/', surfaces: ['document'] },
  { prefix: 'packages/client/src/lib/database/', surfaces: ['database'] },
  { prefix: 'plugins/database/functions/', surfaces: ['database'] },
  { prefix: 'plugins/3d/functions/', surfaces: ['blender'] },
  { prefix: 'plugins/preferences/functions/', surfaces: ['preferences'] },
  { prefix: 'plugins/image/', surfaces: ['image'] },
  { prefix: 'plugins/cad/', surfaces: ['cad'] },
  { prefix: 'plugins/browser/', surfaces: ['browser'] },
  { prefix: 'plugins/music/', surfaces: ['music'] },
  { prefix: 'plugins/slide/', surfaces: ['slide'] },
  { prefix: 'plugins/remote/', surfaces: ['remote'] },
  { prefix: 'plugins/explorer/', surfaces: ['explorer'] },
  { prefix: 'plugins/agent/functions/', surfaces: ['agent'] },
  { prefix: 'packages/client/src/lib/layout/', surfaces: ['shell', 'preferences'] },
  { prefix: '.data/resourcepacks/', surfaces: ['shell', 'preferences'] },
  { prefix: 'packages/client/src/lib/theme', surfaces: ['shell', 'preferences'] },
  { prefix: 'packages/client/src/theme', surfaces: ['shell', 'preferences'] },
  { prefix: 'packages/client/src/index.css', surfaces: ['shell', 'preferences'] },
  { prefix: 'packages/client/src/i18n/', surfaces: ['shell'] },
  { prefix: 'packages/client/src/components/ui/', surfaces: ['shell'] },
  { prefix: 'packages/client/src/components/hairline/', surfaces: ['shell'] },
  { prefix: 'packages/client/src/components/react-bits/', surfaces: ['shell'] },
  { prefix: 'packages/client/src/components/', surfaces: ['shell'] },
  { prefix: 'packages/client/src/panels/', surfaces: ['shell'] },
  { prefix: 'packages/client/src/App', surfaces: ['shell'] },
  { prefix: 'packages/client/src/main', surfaces: ['shell'] },
  { prefix: 'index.html', surfaces: ['shell'] },
  { prefix: 'public/', surfaces: ['shell'] },
];

export interface ScreenshotPlan {
  surfaces: ScreenshotSurface[];
  /** Surface ids dropped by the cap, named so nothing hides. */
  omitted: string[];
  /** Changed files that mapped to a surface. */
  uiFiles: string[];
  /**
   * Keep the first-use tour overlay in frame: only when the change
   * itself touches the coach-mark surfaces. Every other capture
   * seeds the tour as seen so it never obscures the changed surface.
   */
  keepTour: boolean;
}

export const TOUR_FILES = [
  'packages/client/src/components/CoachMarks.tsx',
  'packages/client/src/lib/coach-marks/',
];

export function planScreenshots(
  files: string[],
  existingCanonicalIds: string[] = SCREENSHOT_SURFACES.map((surface) => surface.id),
): ScreenshotPlan {
  const wanted = new Set<string>();
  // A surface with no canonical screenshot yet is always planned:
  // the one-per-surface set completes itself instead of waiting
  // for a change that happens to touch that surface.
  for (const surface of SCREENSHOT_SURFACES)
    if (!existingCanonicalIds.includes(surface.id)) wanted.add(surface.id);
  const uiFiles: string[] = [];
  for (const file of files) {
    const rule = RULES.find((r) => file.startsWith(r.prefix));
    if (!rule) continue;
    uiFiles.push(file);
    for (const id of rule.surfaces) wanted.add(id);
  }
  const ordered = SCREENSHOT_SURFACES.filter((s) => wanted.has(s.id));
  return {
    surfaces: ordered.slice(0, MAX_SURFACES),
    omitted: ordered.slice(MAX_SURFACES).map((s) => s.id),
    uiFiles,
    keepTour: files.some((file) => TOUR_FILES.some((prefix) => file.startsWith(prefix))),
  };
}

export interface CapturedSurface {
  id: string;
  label: string;
  file: string | null;
  /** False when the surface could not be opened: the capture shows
   * a prior surface and must never replace the canonical file. */
  opened: boolean;
  errors: string[];
}

// --- Capture ---------------------------------------------------------------

async function gh(args: string[], stdin?: string): Promise<{ code: number; out: string }> {
  const proc = Bun.spawn(['gh', ...args], {
    stdin: stdin === undefined ? 'ignore' : 'pipe',
    stdout: 'pipe',
    stderr: 'pipe',
  });
  if (stdin !== undefined && proc.stdin) {
    proc.stdin.write(stdin);
    await proc.stdin.end();
  }
  const [out, code] = await Promise.all([new Response(proc.stdout).text(), proc.exited]);
  return { code, out: out.trim() };
}

function gitFiles(base: string, head: string): string[] {
  const proc = Bun.spawnSync(['git', 'diff', '--name-only', `${base}...${head}`], {
    stdout: 'pipe',
    stderr: 'pipe',
  });
  if (proc.exitCode !== 0)
    throw new Error(`git diff ${base}...${head} failed: ${proc.stderr.toString()}`);
  return proc.stdout
    .toString()
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
}

function isAncestor(base: string, head: string): boolean {
  return (
    Bun.spawnSync(['git', 'merge-base', '--is-ancestor', base, head], {
      stdout: 'ignore',
      stderr: 'ignore',
    }).exitCode === 0
  );
}

async function capture(plan: ScreenshotPlan, outDir: string): Promise<CapturedSurface[]> {
  const chrome = resolveChromeBin();
  const playwrightEntry = path.join(pwtestDir(), 'node_modules/playwright-core/index.mjs');
  if (!chrome || !existsSync(playwrightEntry))
    throw new Error(`playwright-core/chrome not found under ${pwtestDir()}`);
  // biome-ignore lint/suspicious/noExplicitAny: external tool, no repo types
  const { chromium } = (await import(pathToFileURL(playwrightEntry).href)) as any;
  const base = process.env.DOCKFLOW_URL ?? 'http://127.0.0.1:5173/';
  mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] });
  const captured: CapturedSurface[] = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
    page.setDefaultTimeout(60_000);
    let errors: string[] = [];
    page.on('pageerror', (error: Error) => errors.push(String(error).slice(0, 200)));
    page.on('console', (msg: { type: () => string; text: () => string }) => {
      if (msg.type() === 'error') errors.push(msg.text().slice(0, 200));
    });
    // biome-ignore lint/suspicious/noExplicitAny: playwright locator, no repo types
    const domClick = (locator: any) =>
      locator.evaluate((el: HTMLElement) => el.click()).catch(() => undefined);
    const dismissServerDialog = async () => {
      const button = page.locator('button', { hasText: 'Continue without a server' }).first();
      if ((await button.count().catch(() => 0)) > 0) {
        await domClick(button);
        await page.waitForTimeout(500);
      }
    };

    // Fresh profile = unseen tour overlaying every capture. Seed it
    // seen unless the change is the tour itself (plan.keepTour) or
    // the run opts in with DOCKFLOW_KEEP_TOUR=1.
    const keepTour = plan.keepTour || process.env.DOCKFLOW_KEEP_TOUR === '1';
    if (!keepTour) await seedCoachMarksSeen(page);
    await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 180_000 });
    const exactSignIn = () => page.locator('button', { hasText: SIGN_IN_BUTTON_TEXT });
    // Wait for the shell, not Sign in itself: with the sidebar
    // collapsed the account button is not mounted at all, so waiting
    // on it would burn the full 90s before the expand step below.
    await page
      .waitForFunction(
        () =>
          [...document.querySelectorAll('button')].some(
            (button) =>
              button.textContent?.trim() === 'Sign in' ||
              ['Show sidebar', 'Hide sidebar'].includes(button.getAttribute('aria-label') ?? ''),
          ),
        undefined,
        { timeout: 90_000 },
      )
      .catch(() => undefined);
    await dismissServerDialog();
    // Expand the sidebar when the default layout collapsed it, as a
    // user would to reach Sign in (same flow as e2e-flow.ts). Retry:
    // the toggle click can land before the shell finishes mounting.
    const visibleExactSignIn = async () => {
      const buttons = exactSignIn();
      for (let i = 0; i < (await buttons.count().catch(() => 0)); i++) {
        if (
          await buttons
            .nth(i)
            .isVisible()
            .catch(() => false)
        )
          return true;
      }
      return false;
    };
    for (let attempt = 0; attempt < 6 && !(await visibleExactSignIn()); attempt++) {
      const showSidebarButton = page
        .getByRole('button', { name: 'Show sidebar', exact: true })
        .first();
      if ((await showSidebarButton.count().catch(() => 0)) > 0) await domClick(showSidebarButton);
      await page.waitForTimeout(1500);
    }

    // Sign in with the e2e test account (same flow as e2e-flow.ts;
    // CI seeds it via .dev/scripts/ci-seed-e2e.ts, local creates it).
    const signInButtons = exactSignIn();
    if ((await signInButtons.count().catch(() => 0)) > 0) {
      let signInButton = signInButtons.first();
      for (let i = 0; i < (await signInButtons.count().catch(() => 0)); i++) {
        if (
          await signInButtons
            .nth(i)
            .isVisible()
            .catch(() => false)
        ) {
          signInButton = signInButtons.nth(i);
          break;
        }
      }
      for (let attempt = 0; attempt < 4; attempt++) {
        await domClick(signInButton);
        const opened = await page
          .locator('#auth-email')
          .waitFor({ timeout: 20_000 })
          .then(() => true)
          .catch(() => false);
        if (opened) break;
        if (attempt === 3) throw new Error('auth dialog did not open');
      }
      await page.locator('#auth-email').fill(E2E_EMAIL);
      await page.locator('#auth-password').fill(E2E_PASSWORD);
      await page.locator('#auth-password').press('Enter');
      await page
        .locator('#auth-email')
        .waitFor({ state: 'hidden', timeout: 20_000 })
        .catch(() => undefined);
      if (
        await page
          .locator('#auth-email')
          .isVisible()
          .catch(() => false)
      ) {
        await domClick(
          page.locator('[role="dialog"] button', { hasText: 'Create account' }).last(),
        );
        await page.waitForTimeout(800);
        const name = page.locator('#auth-name');
        if (await name.isVisible().catch(() => false)) await name.fill('E2E Test');
        await page.locator('#auth-email').fill(E2E_EMAIL);
        await page.locator('#auth-password').fill(E2E_PASSWORD);
        await domClick(page.locator('form:has(#auth-email) button[type="submit"]').first());
        await page
          .locator('#auth-email')
          .waitFor({ state: 'hidden', timeout: 30_000 })
          .catch(() => undefined);
      }
    }
    await dismissServerDialog();
    const showSidebar = page.getByRole('button', { name: 'Show sidebar', exact: true }).first();
    if ((await showSidebar.count().catch(() => 0)) > 0) {
      await domClick(showSidebar);
      await page.waitForTimeout(1200);
    }

    const openSurface = async (surface: ScreenshotSurface): Promise<boolean> => {
      if (!surface.label) return true;
      if (surface.selector) {
        const button = page.locator(surface.selector).first();
        if ((await button.count().catch(() => 0)) > 0) {
          await domClick(button);
          await page.waitForTimeout(2500);
          return true;
        }
      }
      for (const name of [surface.label, ...surface.aliases]) {
        // Never a same-named button inside an open panel: the one
        // Settings app's nav carries Terminal/Browser/Database/...
        // sections, which switch the form instead of opening a panel.
        // The panel's own button lives in the shell chrome, outside
        // every panel host.
        const clicked = await page
          .evaluate((panelName: string) => {
            const candidates = [...document.querySelectorAll<HTMLButtonElement>('button')].filter(
              (element) =>
                !element.closest('[data-panel-id]') &&
                (element.getAttribute('aria-label') === panelName ||
                  element.textContent?.trim().replace(/\s+/g, ' ') === panelName),
            );
            const target =
              candidates.find((element) => element.getClientRects().length > 0) ?? candidates[0];
            target?.click();
            return Boolean(target);
          }, name)
          .catch(() => false);
        if (clicked) {
          await page.waitForTimeout(2500);
          return true;
        }
      }
      // Unpinned panels: account menu carries Preferences;
      // View > Panels carries the rest, as a user would open them.
      for (const menuName of surface.id === 'preferences' ? ['Account', 'View'] : ['View']) {
        const menu = page.getByRole('button', { name: menuName, exact: true }).first();
        if ((await menu.count().catch(() => 0)) === 0) continue;
        await menu.click({ timeout: 10_000 }).catch(() => undefined);
        await page.waitForTimeout(800);
        for (const name of [surface.label, ...surface.aliases, 'Panels']) {
          const item = page.locator('[role="menuitem"]', { hasText: name }).first();
          if ((await item.count().catch(() => 0)) === 0) continue;
          await item.hover({ timeout: 10_000 }).catch(() => undefined);
          await page.waitForTimeout(800);
          await item.click({ timeout: 10_000 }).catch(() => undefined);
          await page.waitForTimeout(800);
          if (name !== 'Panels') {
            await page.keyboard.press('Escape').catch(() => undefined);
            await page.waitForTimeout(2000);
            return true;
          }
          // Panels submenu opened: now click the panel itself.
          for (const panelName of [surface.label, ...surface.aliases]) {
            const panelItem = page.locator('[role="menuitem"]', { hasText: panelName }).first();
            if ((await panelItem.count().catch(() => 0)) > 0) {
              await panelItem.click({ timeout: 10_000 }).catch(() => undefined);
              await page.waitForTimeout(2500);
              return true;
            }
          }
        }
        await page.keyboard.press('Escape').catch(() => undefined);
      }
      // Last resort, as a user would: command palette search by
      // surface label (problems has no labelled opener in the
      // default layout). The palette input is focused on open;
      // type into it, then click the matching option. If search
      // finds nothing, the Panels tab lists every panel.
      await page.keyboard.press('Control+k').catch(() => undefined);
      await page.waitForTimeout(800);
      await page.keyboard.type(surface.label).catch(() => undefined);
      await page.waitForTimeout(1200);
      let option = page.locator('[role="option"]', { hasText: surface.label }).first();
      if ((await option.count().catch(() => 0)) === 0) {
        const panelsTab = page.locator('button', { hasText: /^Panels$/ }).first();
        if ((await panelsTab.count().catch(() => 0)) > 0) {
          await domClick(panelsTab);
          await page.waitForTimeout(800);
          option = page.locator('[role="option"]', { hasText: surface.label }).first();
        }
      }
      if ((await option.count().catch(() => 0)) > 0) {
        await domClick(option);
        await page.waitForTimeout(2500);
        return true;
      }
      await page.keyboard.press('Escape').catch(() => undefined);
      const labels = await page
        .evaluate(() =>
          [...document.querySelectorAll('button, [role="menuitem"]')]
            .map(
              (el) => el.getAttribute('aria-label') ?? el.textContent?.trim().replace(/\s+/g, ' '),
            )
            .filter(Boolean)
            .slice(0, 120),
        )
        .catch(() => []);
      console.log(
        `pr-screenshots: open failed for ${surface.id}; labels=${JSON.stringify(labels)}`,
      );
      return false;
    };

    // Agent capture must show the composer toolbar, not the empty
    // state or the Assistant view (#1851): the model picker and the
    // gateway status render only inside a model conversation. Open
    // one as a user would (the sidebar/empty-state "New agent"
    // button) when no picker is in frame, then require the picker.
    const ensureAgentComposer = async (): Promise<boolean> => {
      const picker = page.locator(AGENT_MODEL_PICKER_SELECTOR).first();
      const pickerVisible = () =>
        picker
          .waitFor({ state: 'visible', timeout: 3_000 })
          .then(() => true)
          .catch(() => false);
      if (await pickerVisible()) return true;
      const newAgent = page
        .getByRole('button', { name: AGENT_NEW_CONVERSATION_LABEL, exact: true })
        .first();
      if ((await newAgent.count().catch(() => 0)) === 0) return false;
      await domClick(newAgent);
      return picker
        .waitFor({ state: 'visible', timeout: 20_000 })
        .then(() => true)
        .catch(() => false);
    };

    for (const surface of plan.surfaces) {
      errors = [];
      const label = surface.label ?? 'Shell';
      const file = `${surface.id}.png`;
      try {
        let opened = await openSurface(surface);
        if (opened && surface.id === 'agent' && !(await ensureAgentComposer())) {
          // A capture without the composer toolbar must never
          // replace the canonical agent screenshot.
          opened = false;
          errors.push('agent composer model picker not in frame at capture');
        }
        await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => undefined);
        await page.waitForTimeout(1000);
        // Tour guard: if a coach mark still overlays the surface
        // (seed missed, new mark), dismiss it as a user would and
        // name it in the manifest instead of shipping an obscured
        // screenshot silently. keepTour captures show it on purpose.
        if (!keepTour) {
          const coach = page.locator('[data-coach-mark]').first();
          if ((await coach.count().catch(() => 0)) > 0) {
            errors.push('tour overlay present at capture; dismissed via Skip tour');
            await domClick(coach.locator('button', { hasText: 'Skip tour' }).first());
            await coach.waitFor({ state: 'hidden', timeout: 5_000 }).catch(() => undefined);
            await page.waitForTimeout(300);
          }
        }
        await page.screenshot({ path: path.join(outDir, file) });
        captured.push({
          id: surface.id,
          label,
          file,
          opened,
          errors: opened
            ? [...errors]
            : [`could not open ${label}; screenshot shows prior surface`, ...errors],
        });
        console.log(`pr-screenshots: captured ${surface.id}${opened ? '' : ' (open failed)'}`);
      } catch (error) {
        captured.push({
          id: surface.id,
          label,
          file: null,
          opened: false,
          errors: [...errors, String(error)],
        });
        console.error(`pr-screenshots: FAIL ${surface.id} — ${String(error)}`);
      }
    }
  } finally {
    await browser.close();
  }
  return captured;
}

async function postToPr(input: {
  repo: string;
  pr: number;
  branch: string;
  sha: string;
  outDir: string;
  captured: CapturedSurface[];
  omitted: string[];
}): Promise<void> {
  await uploadCaptures({ ...input, label: `PR #${input.pr}` });
  const runUrl =
    process.env.GITHUB_SERVER_URL && process.env.GITHUB_RUN_ID
      ? `${process.env.GITHUB_SERVER_URL}/${input.repo}/actions/runs/${process.env.GITHUB_RUN_ID}`
      : undefined;
  const comment = screenshotComment({ ...input, artifactUrl: runUrl });
  const comments = await gh([
    'api',
    `repos/${input.repo}/issues/${input.pr}/comments?per_page=100`,
    '--jq',
    `[.[] | select(.body | contains("${COMMENT_MARKER}")) | .id] | first // empty`,
  ]);
  if (comments.code === 0 && comments.out) {
    const patched = await gh(
      [
        'api',
        '--method',
        'PATCH',
        `repos/${input.repo}/issues/comments/${comments.out}`,
        '--input',
        '-',
      ],
      JSON.stringify({ body: comment }),
    );
    if (patched.code !== 0) throw new Error('PR comment update failed');
    console.log(`pr-screenshots: updated PR #${input.pr} comment ${comments.out}`);
  } else {
    const posted = await gh(
      ['api', `repos/${input.repo}/issues/${input.pr}/comments`, '--input', '-'],
      JSON.stringify({ body: comment }),
    );
    if (posted.code !== 0) throw new Error('PR comment post failed');
    console.log(`pr-screenshots: posted PR #${input.pr} comment`);
  }
  // No CI/Up-to-date dispatch here: the canonical-screenshot
  // commit fires pull_request synchronize, which already runs
  // both on the exact new head. Dispatching as well created a
  // duplicate pair per screenshot commit (measured 2027-01-01:
  // 30/30 dispatched runs had a pull_request twin on the same
  // head; dispatched CI cancelled, dispatched Up to date failed
  // on the empty dispatch PR body). See issue #1956.
}

/** Publish a `dev` landing batch: branch upload + run step summary. */
async function postToDevLanding(input: {
  repo: string;
  sha: string;
  outDir: string;
  captured: CapturedSurface[];
  omitted: string[];
}): Promise<void> {
  // No upload on dev landing: dev is PR-protected, so a direct
  // canonical commit is rejected. It is also unnecessary — every
  // change reaches dev through a PR whose branch already replaced
  // the canonical screenshots in place before merge, and missing
  // surfaces are force-planned on PRs. The dev run only publishes
  // the summary pointing at the canonical files on dev.
  const summary = screenshotSummary(input);
  writeFileSync(path.join(input.outDir, 'summary.md'), summary);
  if (process.env.GITHUB_STEP_SUMMARY) {
    const { appendFileSync } = await import('node:fs');
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
  }
  console.log(`pr-screenshots: published dev landing ${input.sha.slice(0, 9)} summary`);
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const arg = (name: string) => {
    const index = args.indexOf(name);
    return index >= 0 ? args[index + 1] : undefined;
  };
  const head = arg('--head') ?? process.env.PR_HEAD_SHA ?? 'HEAD';
  const base = resolveDiffBase(arg('--base') ?? process.env.PR_BASE_SHA ?? 'origin/dev', head);
  const filesArg = arg('--files');
  const files = filesArg
    ? readFileSync(filesArg, 'utf8')
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
    : gitFiles(base, head);
  const behind = !filesArg && !isAncestor(base, head);
  // A canonical-screenshot commit re-triggers this workflow via
  // pull_request synchronize; planning from the whole PR diff
  // would re-capture the same surfaces, commit differing image
  // bytes, and loop forever, resetting exact-head checks each time.
  const headSubject = Bun.spawnSync(['git', 'log', '-1', '--format=%s', head], {
    stdout: 'pipe',
    stderr: 'pipe',
  })
    .stdout.toString()
    .trim();
  const screenshotCommit = headSubject.startsWith('screenshots:');
  const plan =
    behind || screenshotCommit
      ? { surfaces: [], omitted: [], uiFiles: [], keepTour: false }
      : planScreenshots(files, existingCanonicalScreenshotIds(process.cwd()));
  console.log(
    `pr-screenshots: ${files.length} changed file(s), ${plan.uiFiles.length} UI, surfaces=[${plan.surfaces.map((s) => s.id).join(', ')}]${plan.omitted.length ? ` omitted=[${plan.omitted.join(', ')}]` : ''}${behind ? ' (behind base: skipped)' : ''}${screenshotCommit ? ' (screenshot commit: skipped)' : ''}`,
  );
  if (process.env.GITHUB_OUTPUT) {
    const { appendFileSync } = await import('node:fs');
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      `surfaces=${plan.surfaces.map((s) => s.id).join(',')}\nhas_surfaces=${plan.surfaces.length > 0}\n`,
    );
  }
  if (args.includes('--plan') || plan.surfaces.length === 0) process.exit(0);

  const outDir = arg('--out') ?? 'pr-screenshots';
  const captured = await capture(plan, outDir);
  const sha = process.env.PR_HEAD_SHA ?? head;
  writeFileSync(
    path.join(outDir, 'manifest.json'),
    JSON.stringify(
      { sha, base, surfaces: captured, omitted: plan.omitted, uiFiles: plan.uiFiles },
      null,
      2,
    ),
  );
  const ok = captured.filter((c) => c.file).length;
  console.log(`pr-screenshots: ${ok}/${captured.length} captured into ${outDir}/`);
  if (args.includes('--post')) {
    const repo = process.env.GITHUB_REPOSITORY;
    const pr = Number(process.env.PR_NUMBER);
    const branch = process.env.PR_HEAD_REF;
    if (!repo || !pr || !branch)
      throw new Error('--post needs GITHUB_REPOSITORY, PR_NUMBER and PR_HEAD_REF');
    await postToPr({ repo, pr, branch, sha, outDir, captured, omitted: plan.omitted });
  }
  if (args.includes('--post-dev')) {
    const repo = process.env.GITHUB_REPOSITORY;
    if (!repo) throw new Error('--post-dev needs GITHUB_REPOSITORY');
    await postToDevLanding({ repo, sha, outDir, captured, omitted: plan.omitted });
  }
  process.exit(ok > 0 ? 0 : 1);
}
