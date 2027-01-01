/**
 * Live-work rows + plans coverage map (issue #1821).
 *
 * Every open GitHub issue is live work; a live issue with no requirement
 * row is invisible to the reconstructable definition of the app. This
 * script renders one open row per open issue into
 * `.agents/requirements/live-work.md`, grouped by priority, from the
 * checked-in snapshot `requirements-live-work-issues.json` (refresh:
 * `gh issue list --state open --limit 500 --json number,title,labels,body`
 * then `--write --issues-json <file>`). The snapshot distils each issue
 * body into the behaviour it names and its acceptance checklist, so a
 * row reconstructs the work from requirements alone (#1773: 326/326
 * rows were tautological title restatements). The gate checks the
 * rendered file against the snapshot, never the network. A row flips
 * only when the issue behaviour is implemented and verified end to
 * end; the owning checklist named in the row carries the long-lived
 * behaviour detail, the issue carries sequencing and discussion.
 * Regeneration preserves `req:` id carriers by issue number and
 * heading text.
 *
 * It also renders `.agents/requirements/plans-coverage.md`: every
 * former plan (the plans directory is deleted; live plans are owning
 * GitHub issues, contracts are requirements) mapped by name to the
 * requirements files named as carrying its contract. The former-plan
 * list is pinned in `FORMER_PLANS` below — the historical list at
 * deletion — so deleting a coverage row or a disposition marker
 * cannot silently shrink the map. Status derives from disposition
 * markers in requirements files (`former plan: <file>; disposition:
 * preserved|semantic-successor`), else a same-slug requirements file
 * (`converted`), else the family checklist, else `unmapped` — the
 * conversion remainder. This gate checks the name mapping and marker
 * presence only: it does not compare former-plan content (the plans
 * survive in git history), so the map is not proof that the deletion
 * lost no contract content.
 *
 *   bun .dev/scripts/requirements-live-work.ts           # gate
 *   bun .dev/scripts/requirements-live-work.ts --write   # render
 *   bun .dev/scripts/requirements-live-work.ts --write --issues-json <gh.json>
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { stripRowDetail } from './requirements-detail';
import { assignMissingIds, listRequirementsFiles } from './requirements-rows';

const root = path.resolve(import.meta.dir, '../..');
const SNAPSHOT = '.dev/scripts/requirements-live-work-issues.json';

export interface LiveIssue {
  number: number;
  title: string;
  labels: string[];
  /** Behaviour named by the issue body, distilled at snapshot refresh. */
  behaviour?: string;
  /** Acceptance checklist items from the issue body, distilled. */
  acceptance?: string[];
}

function cleanIssueText(text: string): string {
  return stripRowDetail(
    text
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\b20\d\d-\d\d-\d\d\b/g, '')
      // Requirements paths name the contract surface and stay (basename
      // only); source paths are implementation location and stripRowDetail
      // removes them below. Never replace either with a placeholder: a
      // redacted path as the whole behaviour reconstructs nothing.
      .replace(/`\.agents\/requirements\/([^`]+)`/g, '`$1`')
      .replace(/\b\d+\s+(checked|open)\s+(boxes|items|clauses|issues)\b/gi, '$1 $2')
      .replace(/\b\d+\s+(checked|open)\s*\//gi, '$1 /')
      .replace(/\b\d+\s*\/\s*\d+\s+(checked|open)\b/gi, '$1')
      .replace(/\b\d+\s+(checked|open|items|boxes)\b/gi, '$1')
      .replace(/\s+/g, ' ')
      .trim(),
  );
}

function truncate(text: string, limit: number): string {
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit);
  const sentence = cut.lastIndexOf('. ');
  return `${sentence > limit / 2 ? cut.slice(0, sentence + 1) : cut.trimEnd()}…`;
}

const BOILERPLATE =
  /^(proper todo issue\.?|files:|programme issue[.:]|parent programme:|parent:|plans conversion\b|this issue body is that home\b|status decision\b)/i;
const SKIP_SECTION =
  /^(status decision|non-goals|plan|progress|dependencies|affected areas|verification|decisions needed|child issues|lanes|audit scope)/i;

function sectionText(body: string, names: RegExp): string[] {
  const out: string[] = [];
  let active = false;
  for (const line of body.split('\n')) {
    const heading = line.match(/^#{1,6}\s+(.*)$/);
    if (heading) {
      active = names.test((heading[1] ?? '').trim());
      continue;
    }
    if (active) out.push(line);
  }
  return out;
}

function bullets(lines: string[]): string[] {
  const items: string[] = [];
  for (const line of lines) {
    const item = line.match(/^\s*(?:[-*]|\d+\.)\s+(?:\[[ x]\]\s+)?(.*)$/);
    if (item?.[1]) items.push(item[1]);
    else if (/^\s+\S/.test(line) && items.length > 0) items[items.length - 1] += ` ${line.trim()}`;
  }
  return items;
}

function substantive(text: string): boolean {
  return text.length > 40 && !BOILERPLATE.test(text) && !/^the named module\b/i.test(text);
}

/** Distil an issue body into behaviour + acceptance for the snapshot.
 * Behaviour is the named scope (Status/counts, Goal, Scope, else the
 * first substantive paragraphs), never the Files/parent boilerplate
 * that heads templated bodies. Acceptance is the Acceptance section
 * (plain or checkbox bullets), else Verification bullets, else open
 * checkboxes outside child-issue lists. */
function distillAcceptance(withoutCode: string): string[] {
  let acceptance = bullets(sectionText(withoutCode, /^acceptance\b/i))
    .map((item) => truncate(cleanIssueText(item), 220))
    .filter(Boolean)
    .slice(0, 8);
  if (acceptance.length === 0) {
    const prose = cleanIssueText(
      sectionText(withoutCode, /^acceptance\b/i)
        .filter((line) => !/^\s*(#|>|\|)/.test(line))
        .join(' '),
    );
    if (prose) acceptance = [truncate(prose, 440)];
  }
  if (acceptance.length === 0) {
    const inline = withoutCode.match(/(?:^|\n)Acceptance:\s*([^\n]+(?:\n\s*- [^\n]+)*)/)?.[1] ?? '';
    const items = bullets(inline.split('\n'));
    acceptance = (items.length > 0 ? items : [inline])
      .map((item) => truncate(cleanIssueText(item), 220))
      .filter(Boolean)
      .slice(0, 8);
  }
  if (acceptance.length === 0)
    acceptance = bullets(sectionText(withoutCode, /^verification\b/i))
      .map((item) => truncate(cleanIssueText(item), 220))
      .filter(Boolean)
      .slice(0, 8);
  if (acceptance.length === 0) {
    const expected = withoutCode.match(/Expected:\s*([^\n]+)/)?.[1] ?? '';
    if (expected) acceptance = [truncate(cleanIssueText(expected), 440)];
  }
  if (acceptance.length === 0) {
    for (const line of withoutCode.split('\n')) {
      const item = line.match(/^\s*- \[ \]\s+(.*)$/);
      if (item && acceptance.length < 8 && !/^#\d+\b/.test(item[1] ?? '')) {
        const text = truncate(cleanIssueText(item[1] ?? ''), 220);
        if (text) acceptance.push(text);
      }
    }
  }
  return acceptance;
}

function distillBehaviour(withoutCode: string): string {
  const status = withoutCode.match(/\*\*Status\/counts:\*\*\s*([^\n]+)/)?.[1] ?? '';
  const goal = sectionText(withoutCode, /^goal\b/i)
    .filter((line) => !/^\s*(#|>|\|)/.test(line))
    .join(' ');
  const scope = bullets(sectionText(withoutCode, /^scope\b/i)).join('; ');
  const candidates = [status, goal, scope]
    .map(cleanIssueText)
    .filter((text) => substantive(text) || (text.length > 20 && !BOILERPLATE.test(text)));
  let behaviour = candidates.join(' ');
  if (!substantive(behaviour)) {
    const paragraphs: string[] = [];
    let section = '';
    for (const block of withoutCode.split(/\n\s*\n/)) {
      const heading = block.match(/^#{1,6}\s+(.*)$/m);
      if (heading) section = (heading[1] ?? '').trim();
      if (SKIP_SECTION.test(section) || /^acceptance\b/i.test(section)) continue;
      const text = cleanIssueText(
        block
          .split('\n')
          .filter((line) => !/^\s*(#|>|\||- \[)/.test(line))
          .join(' '),
      );
      if (substantive(text)) paragraphs.push(text);
      if (paragraphs.join(' ').length > 300) break;
    }
    behaviour = paragraphs.slice(0, 2).join(' ');
  }
  if (!substantive(behaviour)) {
    // Bodies that are only Plan + Acceptance: the plan paragraph is
    // the named behaviour.
    const plan = cleanIssueText(
      sectionText(withoutCode, /^plan\b/i)
        .filter((line) => !/^\s*(#|>|\||- \[)/.test(line))
        .join(' '),
    );
    if (substantive(plan)) behaviour = plan;
  }
  return truncate(behaviour, 520);
}

export function distillIssueBody(body: string): { behaviour: string; acceptance: string[] } {
  const withoutCode = body.replace(/```[\s\S]*?```/g, '').replace(/<!--[^>]*-->/g, '');
  let behaviour = distillBehaviour(withoutCode);
  let acceptance = distillAcceptance(withoutCode);
  if (/^Programme issue[.:]/i.test(behaviour) || !substantive(behaviour)) {
    // Scope is only the Planned items checklist; name those
    // deliverables in behaviour and acceptance.
    let items = bullets(sectionText(withoutCode, /^planned items\b/i))
      .map((item) => cleanIssueText(item.replace(/\s+Files:.*$/, '')))
      .filter(Boolean);
    if (items.length === 0)
      items = [...withoutCode.matchAll(/^-\s+(#\d+\s+.+)$/gm)].map((match) =>
        cleanIssueText(match[1] ?? ''),
      );
    if (items.length > 0) {
      behaviour = truncate(`Planned deliverables: ${items.join('; ')}`, 900);
      acceptance = [...items, ...acceptance];
    }
  }
  if (/^Close the open requirement boxes/.test(behaviour)) {
    // Programme children name their scope only in the acceptance
    // section list; carry those section names into the behaviour so
    // the row is not identical boilerplate across children.
    const sections = acceptance
      .map((item) => item.match(/§\s*"([^"]+)"/)?.[1])
      .filter((name): name is string => Boolean(name));
    if (sections.length > 0) {
      const remainder = behaviour.match(/Named remainder: [^.]*\./)?.[0] ?? '';
      behaviour = truncate(
        `Close the open requirement boxes in sections: ${sections.join('; ')}, ` +
          `to production grade, without regressing the implemented contract. ${remainder}`,
        1200,
      );
    }
  }
  if (acceptance.length === 0 && substantive(behaviour))
    acceptance = [`${truncate(behaviour, 300)} — implemented and verified end to end`];
  return { behaviour, acceptance };
}

/** Snapshot rows must reconstruct the work: named behaviour and
 * acceptance, never boilerplate, placeholders or the generic
 * fallback sentence. */
export function liveWorkFindings(issues: LiveIssue[]): string[] {
  const findings: string[] = [];
  for (const issue of issues) {
    const behaviour = issue.behaviour ?? '';
    if (!substantive(behaviour))
      findings.push(
        `#${issue.number}: behaviour is boilerplate or missing: ${behaviour.slice(0, 80)}`,
      );
    if (/^Close the open requirement boxes listed under Acceptance/.test(behaviour))
      findings.push(`#${issue.number}: behaviour is generic programme boilerplate`);
    if (/^Programme issue[.:]/i.test(behaviour))
      findings.push(`#${issue.number}: behaviour is programme boilerplate`);
    if (/^Close the open requirement boxes in sections:/.test(behaviour) && behaviour.includes('…'))
      findings.push(`#${issue.number}: programme section list is truncated`);
    if (!issue.acceptance?.length) findings.push(`#${issue.number}: acceptance is missing`);
    if (
      issue.acceptance?.some((item) =>
        item.startsWith('the behaviour above is implemented and verified'),
      )
    )
      findings.push(`#${issue.number}: acceptance is the generic fallback sentence`);
  }
  return findings;
}

const OWNING: [RegExp, string][] = [
  [/\b(sheet|spreadsheet|workbook)\b/i, 'sheet.md'],
  [/\b(slide|presentation|pptx)\b/i, 'slide.md'],
  [/\b(document|docx|pdf|word)\b/i, 'document.md'],
  [/\b(video|vlc)\b/i, 'video.md'],
  [/\b(music|audio player)\b/i, 'music.md'],
  [/\b(kicad|pcb|schematic)\b/i, 'kicad.md'],
  [/\b(blender|3d editor)\b/i, 'blender.md'],
  [/\b(cad|fusion)\b/i, 'fusion360.md'],
  [/\b(vs ?code|editor|monaco)\b/i, 'vscode.md'],
  [/\b(github|source control|git)\b/i, 'github.md'],
  [/\b(settings|preferences)\b/i, 'settings.md'],
  [/\b(explorer|files?)\b/i, 'files.md'],
  [/\b(terminal)\b/i, 'terminal.md'],
  [/\b(browser)\b/i, 'browser.md'],
  [/\b(database|postgres|sql|db)\b/i, 'data.md'],
  [/\b(agent|assistant)\b/i, 'agent.md'],
  [/\b(ci|runner|workflow|actions)\b/i, 'quality-ci.md'],
  [/\b(requirements?)\b/i, 'README.md'],
];

/** Owning requirements checklist for an issue, by named surface. */
export function owningChecklist(issue: LiveIssue): string {
  const text = `${issue.title} ${issue.behaviour ?? ''}`;
  return OWNING.find(([pattern]) => pattern.test(text))?.[1] ?? 'live-work.md';
}

const GROUPS: { heading: string; match: (issue: LiveIssue) => boolean }[] = [
  { heading: 'Priority p0', match: (i) => i.labels.includes('priority/p0') },
  { heading: 'Bugs', match: (i) => i.labels.includes('bug') },
  { heading: 'Priority p1', match: (i) => i.labels.includes('priority/p1') },
  { heading: 'Priority p2', match: (i) => i.labels.includes('priority/p2') },
  { heading: 'Priority p3', match: (i) => i.labels.includes('priority/p3') },
  { heading: 'Unlabelled and other', match: () => true },
];

function carriersByKey(existing: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const line of existing.split('\n')) {
    const carrier = line.match(/<!-- req:[a-z0-9-]+ -->/)?.[0];
    if (!carrier) continue;
    const issue = line.match(/\(issue #(\d+)\)/);
    const plan = line.match(/`(?:\.agents\/plans\/)?([A-Za-z0-9-]+\.md)` \|/);
    if (issue) map.set(`issue:${issue[1]}`, carrier);
    else if (plan) map.set(`plan:${plan[1]}`, carrier);
    else if (line.startsWith('#')) map.set(`heading:${line.replace(/\s*<!--.*$/, '')}`, carrier);
    else if (line.startsWith('Generated by')) map.set('intro', carrier);
    else if (/^<!-- req:/.test(line.trim())) map.set('table', carrier);
  }
  return map;
}

export function renderLiveWork(issues: LiveIssue[], existing = ''): string {
  const carriers = carriersByKey(existing);
  const withCarrier = (key: string, line: string) => {
    const carrier = carriers.get(key);
    return carrier ? `${line} ${carrier}` : line;
  };
  const lines = [
    withCarrier('heading:# Live work', '# Live work'),
    '',
    withCarrier(
      'intro',
      'Generated by `.dev/scripts/requirements-live-work.ts` from the open-issue snapshot. Do not edit by hand. Every open issue has exactly one open row here carrying the behaviour the issue names, its acceptance checklist and its owning requirements checklist, distilled from the issue body at snapshot refresh; the row flips only when that behaviour is implemented and verified end to end.',
    ),
    '',
  ];
  const remaining = [...issues].sort((a, b) => a.number - b.number);
  for (const group of GROUPS) {
    const members = remaining.filter(group.match);
    for (const member of members) remaining.splice(remaining.indexOf(member), 1);
    if (members.length === 0) continue;
    lines.push(withCarrier(`heading:## ${group.heading}`, `## ${group.heading}`), '');
    for (const issue of members) {
      const title = stripRowDetail(issue.title.replace(/\s+/g, ' ').trim());
      lines.push(
        withCarrier(
          `issue:${issue.number}`,
          `- [ ] Issue #${issue.number}: ${title} — Remaining: the behaviour below, verified end to end (issue #${issue.number})`,
        ),
      );
      if (issue.behaviour) lines.push(`  Behaviour: ${issue.behaviour}`);
      const acceptance = issue.acceptance?.length
        ? issue.acceptance
        : ['the behaviour above is implemented and verified end to end in the live client'];
      lines.push(`  Acceptance: ${acceptance.join('; ')}`);
      lines.push(`  Owning checklist: ${owningChecklist(issue)}`);
    }
    lines.push('');
  }
  return `${lines.join('\n').trimEnd()}\n`;
}

export interface PlanCoverage {
  plan: string;
  requirements: string[];
  status: 'preserved' | 'semantic-successor' | 'converted' | 'family' | 'unmapped';
}

const FAMILY: Record<string, string[]> = {
  blender: ['blender.md'],
  cad: ['cad.md', 'fusion360.md'],
  fusion360: ['fusion360.md', 'cad.md'],
  illustrator: ['illustrator.md'],
  image: ['photoshop.md'],
  photoshop: ['photoshop.md'],
  sheet: ['sheet.md'],
  slide: ['slide.md'],
  document: ['document.md', 'document-contract.md'],
  music: ['music.md'],
  video: ['video.md'],
  vscode: ['vscode.md'],
  kicad: ['kicad.md'],
  database: ['database.md'],
  github: ['github.md'],
};

/**
 * The former plans at deletion, pinned as the canonical historical
 * list. Reading this list back from the generated coverage map made
 * the gate self-referential: deleting a row together with its marker
 * shrank the map and stayed green. A plan leaves this list only by a
 * deliberate edit here, never by drift in the generated file.
 */
export const FORMER_PLANS: readonly string[] = [
  'README.md',
  'anyone-ssh-and-invites.md',
  'app-version-display.md',
  'autonomy.md',
  'blender-animation.md',
  'blender-armature.md',
  'blender-editor.md',
  'blender-grease-pencil.md',
  'cad-accessibility-i18n.md',
  'cad-bodies.md',
  'cad-draft-combine.md',
  'cad-dress-up.md',
  'cad-form.md',
  'cad-history-depth.md',
  'cad-hole-thread.md',
  'cad-patterns.md',
  'cad-surface-depth.md',
  'cad-surfaces.md',
  'cad-viewport-interaction.md',
  'ci-up-to-date-branches.md',
  'commit-count-versioning.md',
  'context-bus.md',
  'cordis-plugin-system.md',
  'cursors-deeplinks-verification.md',
  'custom-links.md',
  'data-folder.md',
  'database-contracts.md',
  'database-design.md',
  'declarative-layout.md',
  'desktop-tiling.md',
  'fusion360-editor.md',
  'game-dev.md',
  'github-client.md',
  'github-codespaces-copilot.md',
  'github-dependabot-fix.md',
  'github-without-gh-cli.md',
  'host-access.md',
  'icon-size-tokens.md',
  'illustrator-editor.md',
  'image-detail-verification.md',
  'image-filter-verification.md',
  'image-raw-verification.md',
  'import-migrate.md',
  'kicad-board-canvas.md',
  'kicad-board-navigation.md',
  'kicad-board-setup.md',
  'kicad-board-sync.md',
  'kicad-editor.md',
  'kicad-schematic-clipboard.md',
  'kicad-schematic-editor.md',
  'kicad-view3d-models.md',
  'language-pack-format.md',
  'lsp.md',
  'mcp-app-api.md',
  'multipackage-workspace.md',
  'music-acquisition.md',
  'music-app.md',
  'music-browsing-depth.md',
  'music-catalogue-depth.md',
  'music-dynamic-mixes.md',
  'music-formats.md',
  'music-library-sources.md',
  'music-lyrics-depth.md',
  'music-metadata-depth.md',
  'music-playback-engine.md',
  'music-playlist-depth.md',
  'music-podcast-depth.md',
  'music-privacy.md',
  'music-remote-sources.md',
  'music-residency-depth.md',
  'music-residency.md',
  'music-settings-depth.md',
  'oauth-grants.md',
  'one-shell-sidebar.md',
  'photoshop-editor.md',
  'project-management.md',
  'remote-host-shell.md',
  'remote-server-login.md',
  'remote-tailscale.md',
  'settings-cleanup.md',
  'settings-per-profile.md',
  'setup-panel-redesign.md',
  'sheet-app.md',
  'slide-app.md',
  'slide-record.md',
  'slide-review.md',
  'ssh-hosts.md',
  'styling-icon-pack.md',
  'styling-layer-diff.md',
  'styling-profile-inheritance.md',
  'styling-ratchet-gate.md',
  'styling-theme-import.md',
  'update-and-version-switching.md',
  'uuidv7-serial-migration.md',
  'ux-p0-phase1.md',
  'ux-phase12.md',
  'ux-phase14.md',
  'ux-phase17.md',
  'ux-phase23.md',
  'ux-phase24.md',
  'ux-phase25.md',
  'ux-phase27.md',
  'ux-phase29.md',
  'ux-phase33.md',
  'ux-phase5.md',
  'ux-phase9.md',
  'video-cast-dlna.md',
  'video-player.md',
  'video-sout-watch.md',
  'vscode-color-keys.md',
  'vscode-commands-batch3.md',
  'vscode-commands-batch4.md',
  'vscode-format-extended.md',
  'vscode-keybindings-json.md',
  'vscode-panel-preferred-themes.md',
  'vscode-profile.md',
  'vscode-settings-batch2.md',
  'vscode-settings-batch3.md',
  'vscode-settings-batch4.md',
  'vscode-settings-batch5.md',
  'vscode-terminal-profiles.md',
  'vscode-theme-format.md',
  'vscode-when-clauses.md',
  'vscode-workbench-behaviour.md',
  'vscode-workbench-chrome-2.md',
  'vscode-workbench-chrome.md',
  'yaml-swap.md',
];

const DISPOSITION_RE =
  /former plan: ([A-Za-z0-9-]+\.md); disposition: (preserved|semantic-successor)/g;

export function planCoverage(
  plans: string[],
  requirementFiles: string[],
  requirementText: Map<string, string>,
): PlanCoverage[] {
  const reqSet = new Set(requirementFiles);
  const markers = new Map<string, { files: string[]; status: PlanCoverage['status'] }>();
  for (const file of requirementFiles) {
    for (const match of (requirementText.get(file) ?? '').matchAll(DISPOSITION_RE)) {
      const plan = match[1] ?? '';
      const entry = markers.get(plan) ?? {
        files: [],
        status: match[2] as PlanCoverage['status'],
      };
      if (!entry.files.includes(file)) entry.files.push(file);
      markers.set(plan, entry);
    }
  }
  const formerPlans = [...new Set([...plans, ...markers.keys()])].sort();
  return formerPlans.map((plan) => {
    const marker = markers.get(plan);
    if (marker) return { plan, requirements: marker.files.sort(), status: marker.status };
    const slug = plan.replace(/\.md$/, '');
    if (reqSet.has(plan)) return { plan, requirements: [plan], status: 'converted' };
    const familyKey = Object.keys(FAMILY).find((key) => slug === key || slug.startsWith(`${key}-`));
    const family = (familyKey ? (FAMILY[familyKey] ?? []) : []).filter((file) => reqSet.has(file));
    if (family.length > 0) return { plan, requirements: family.sort(), status: 'family' };
    return { plan, requirements: [], status: 'unmapped' };
  });
}

export function renderPlansCoverage(coverage: PlanCoverage[], existing = ''): string {
  const carriers = carriersByKey(existing);
  const lines = [
    `# Plans to requirements coverage${carriers.get('heading:# Plans to requirements coverage') ? ` ${carriers.get('heading:# Plans to requirements coverage')}` : ''}`,
    '',
    `Generated by \`.dev/scripts/requirements-live-work.ts\`. Do not edit by hand. Every former plan is mapped by name to the requirements files named as carrying its contract: \`preserved\` means a disposition marker in the named file claims the contract detail is carried verbatim there, \`semantic-successor\` means a marker claims a successor definition replaces it, \`converted\` means the same-slug requirements file exists, \`family\` means the family checklist exists, \`unmapped\` is the conversion remainder. The plans directory is deleted; live plans are owning GitHub issues and contracts are requirements. The former-plan list is pinned in the generator, so this map cannot shrink silently; the gate checks this name mapping and marker presence only and does not compare former-plan content, so this map is not proof that the deletion lost no contract content.${carriers.get('intro') ? ` ${carriers.get('intro')}` : ''}`,
    '',
  ];
  const tableCarrier = carriers.get('table');
  if (tableCarrier) lines.push(tableCarrier, '');
  lines.push('| Former plan | Requirements | Status |', '| --- | --- | --- |');
  for (const row of coverage) {
    const carrier = carriers.get(`plan:${row.plan}`);
    lines.push(
      `| \`${row.plan}\` | ${row.requirements.map((f) => `\`${f}\``).join(', ')} | ${row.status} |${carrier ? ` ${carrier}` : ''}`,
    );
  }
  return `${lines.join('\n')}\n`;
}

function collectCoverage(): PlanCoverage[] {
  // The former-plan list is pinned in FORMER_PLANS; disposition
  // markers in requirements files add any former plan it does not
  // name yet.
  const plans = [...FORMER_PLANS];
  // The generated map/live-work files name every plan/issue; they are
  // evidence surfaces, not contract carriers, so they never self-map.
  const requirementFiles = readdirSync(path.join(root, '.agents/requirements')).filter(
    (f) => f.endsWith('.md') && f !== 'plans-coverage.md' && f !== 'live-work.md',
  );
  const text = new Map(
    requirementFiles.map((file) => [
      file,
      readFileSync(path.join(root, '.agents/requirements', file), 'utf8'),
    ]),
  );
  return planCoverage(plans, requirementFiles, text);
}

if (import.meta.main) {
  const write = process.argv.includes('--write');
  const issuesJsonIndex = process.argv.indexOf('--issues-json');
  if (write && issuesJsonIndex >= 0) {
    const raw = JSON.parse(readFileSync(process.argv[issuesJsonIndex + 1] ?? '', 'utf8')) as {
      number: number;
      title: string;
      labels: { name: string }[] | string[];
      body?: string;
    }[];
    const snapshot: LiveIssue[] = raw
      .map((issue) => ({
        number: issue.number,
        title: issue.title,
        labels: issue.labels.map((label) => (typeof label === 'string' ? label : label.name)),
        ...distillIssueBody(issue.body ?? ''),
      }))
      .sort((a, b) => a.number - b.number);
    // Biome format: short label arrays stay on one line.
    const rendered = JSON.stringify(snapshot, null, 2).replace(
      /"labels": \[\n\s+("[^"]*"(?:,\n\s+"[^"]*")*)\n\s+\]/g,
      (_whole, items: string) => `"labels": [${items.replace(/,\n\s+/g, ', ')}]`,
    );
    writeFileSync(path.join(root, SNAPSHOT), `${rendered}\n`);
  }
  const issues = JSON.parse(readFileSync(path.join(root, SNAPSHOT), 'utf8')) as LiveIssue[];
  const findings = liveWorkFindings(issues);
  if (findings.length > 0) {
    for (const finding of findings.slice(0, 20))
      console.error(`requirements-live-work: FAIL ${finding}`);
    console.error(
      `requirements-live-work: ${findings.length} snapshot rows do not reconstruct their work; refresh the snapshot from issue bodies carrying named scope and acceptance`,
    );
    process.exit(1);
  }
  const rendered: Record<string, string> = {};
  for (const name of ['live-work.md', 'plans-coverage.md']) {
    const file = path.join(root, '.agents/requirements', name);
    const existing = existsSync(file) ? readFileSync(file, 'utf8') : '';
    rendered[name] =
      name === 'live-work.md'
        ? renderLiveWork(issues, existing)
        : renderPlansCoverage(collectCoverage(), existing);
  }
  if (write) {
    // Allocate ids for new rows through the canonical allocator, with
    // the whole corpus reserved so ids never collide.
    const sources = new Map(
      listRequirementsFiles(root).map((file) => [
        file,
        readFileSync(path.join(root, file), 'utf8'),
      ]),
    );
    for (const [name, content] of Object.entries(rendered))
      sources.set(`.agents/requirements/${name}`, content);
    const { changed } = assignMissingIds(sources);
    for (const name of Object.keys(rendered)) {
      const allocated = changed.get(`.agents/requirements/${name}`);
      if (allocated) rendered[name] = allocated;
    }
  }
  let failures = 0;
  for (const [name, content] of Object.entries(rendered)) {
    const file = path.join(root, '.agents/requirements', name);
    if (write) writeFileSync(file, content);
    else if (!existsSync(file) || readFileSync(file, 'utf8') !== content) {
      failures++;
      console.error(
        `requirements-live-work: FAIL .agents/requirements/${name} is stale; run bun .dev/scripts/requirements-live-work.ts --write`,
      );
    }
  }
  if (failures === 0) {
    const coverage = collectCoverage();
    const unmapped = coverage.filter((row) => row.status === 'unmapped').length;
    console.log(
      `requirements-live-work: ok — ${issues.length} live-work rows, ${coverage.length} former plans mapped (${unmapped} unmapped)`,
    );
  }
  process.exit(failures === 0 ? 0 : 1);
}
