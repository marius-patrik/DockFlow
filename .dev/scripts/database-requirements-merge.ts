/**
 * Semantic 3-way merge for the database requirements checklist
 * (.agents/requirements/database.md), the one Markdown file
 * parallel slices all edit on the same lines: each keyset/evidence
 * slice appends a clause to the same checkbox line and bumps the
 * header counts, so a plain line merge conflicts on every landing
 * and the tip holds for a manual union that is mechanical.
 *
 * The merge is structured, never a blind line union:
 * - checkbox lines are keyed by their stable req id
 *   (`.dev/scripts/requirements-rows.ts`; title, the text before the
 *   first ` — ` evidence separator, when a box has no id yet); the
 *   evidence after it is a list of
 *   `; `-separated clauses (semicolons inside backticks/parens do
 *   not split). Both sides' added clauses union in anchor order,
 *   a clause one side removed while the other kept it unchanged
 *   stays removed, and an identical clause lands once.
 * - a true same-box disagreement stays a conflict: both sides
 *   changed the box and landed on opposite checked states, or
 *   both replaced the same `remains:`/`remaining` clause with
 *   different remainders, or one side deleted a box the other
 *   side edited.
 * - the header counts block is never merged as text: checked/open
 *   totals and the per-section line are recomputed from the
 *   merged checkboxes (the measured date is the newest either
 *   side carries; the prose after the per-section list merges
 *   3-way like any other text).
 * - everything else (prose, headings, box order and placement)
 *   merges as a skeleton: checkbox lines and the counts block
 *   become placeholders and `git merge-file` decides. Prose both
 *   sides edited differently conflicts exactly as before.
 */
import { mergeFileText } from './merge-file';

const DATABASE_REQUIREMENTS_PATH = '.agents/requirements/database.md';

export function isDatabaseRequirementsPath(file: string): boolean {
  return file.replace(/^\.\//, '') === DATABASE_REQUIREMENTS_PATH;
}

type DatabaseMergeResult =
  { kind: 'resolved'; text: string } | { kind: 'conflict'; reason: string };

const conflict = (reason: string): DatabaseMergeResult => ({ kind: 'conflict', reason });

interface Box {
  checked: boolean;
  /** Stable req id, or null for a box not yet assigned one. */
  id: string | null;
  title: string;
  clauses: string[];
  line: string;
}

/** Merge key: the stable req id when present, else the title. */
const boxKey = (box: Box) => box.id ?? box.title;

const BOX_RE = /^- \[( |x)\] (.*)$/;
const REMAINS_RE = /^(remains?|remaining)\b/i;

/** Split evidence into clauses on top-level `; ` only. */
function splitClauses(evidence: string): string[] {
  if (!evidence) return [];
  const clauses: string[] = [];
  let depth = 0;
  let inCode = false;
  let start = 0;
  for (let i = 0; i < evidence.length; i++) {
    const ch = evidence.charAt(i);
    if (ch === '`') inCode = !inCode;
    else if (!inCode && (ch === '(' || ch === '[')) depth++;
    else if (!inCode && (ch === ')' || ch === ']')) depth = Math.max(0, depth - 1);
    else if (!inCode && depth === 0 && ch === ';' && evidence[i + 1] === ' ') {
      clauses.push(evidence.slice(start, i).trim());
      start = i + 2;
      i++;
    }
  }
  clauses.push(evidence.slice(start).trim());
  return clauses.filter(Boolean);
}

function parseBox(line: string): Box | null {
  const match = BOX_RE.exec(line);
  if (!match) return null;
  const id = /<!-- req:([a-z0-9-]+) -->/.exec(line)?.[1] ?? null;
  const rest = (match[2] ?? '').replace(/\s*<!-- req:[a-z0-9-]+ -->/g, '');
  const sep = rest.indexOf(' — ');
  const title = (sep >= 0 ? rest.slice(0, sep) : rest).trim();
  const evidence = sep >= 0 ? rest.slice(sep + 3).trim() : '';
  return { checked: match[1] === 'x', id, title, clauses: splitClauses(evidence), line };
}

function renderBox(box: Box): string {
  const evidence = box.clauses.join('; ');
  const carrier = box.id ? ` <!-- req:${box.id} -->` : '';
  return `- [${box.checked ? 'x' : ' '}] ${box.title}${evidence ? ` — ${evidence}` : ''}${carrier}`;
}

/** Merge one box keyed by title across the three stages. */
function mergeBox(
  title: string,
  base: Box | undefined,
  ours: Box,
  theirs: Box,
): { box: Box } | { reason: string } {
  if (ours.line === theirs.line) return { box: ours };
  if (base && ours.line === base.line) return { box: theirs };
  if (base && theirs.line === base.line) return { box: ours };
  if (ours.checked !== theirs.checked) {
    return {
      reason:
        `database.md box "${title}" changed on both sides to opposite states ` +
        `(${ours.checked ? 'checked' : 'open'} vs ${theirs.checked ? 'checked' : 'open'}); ` +
        'integrator decides the verdict once',
    };
  }
  const baseClauses = base?.clauses ?? [];
  const inBase = new Set(baseClauses);
  const addedOurs = ours.clauses.filter((c) => !inBase.has(c));
  const addedTheirs = theirs.clauses.filter((c) => !inBase.has(c));
  const removedOurs = baseClauses.filter((c) => !ours.clauses.includes(c));
  const removedTheirs = baseClauses.filter((c) => !theirs.clauses.includes(c));
  // Both sides rewriting the same remainder differently is a real
  // disagreement about what is left, not two evidences to union.
  const remainsRemovedByBoth = removedOurs.filter(
    (c) => REMAINS_RE.test(c) && removedTheirs.includes(c),
  );
  const remainsOurs = addedOurs.filter((c) => REMAINS_RE.test(c));
  const remainsTheirs = addedTheirs.filter((c) => REMAINS_RE.test(c));
  if (
    remainsRemovedByBoth.length > 0 &&
    remainsOurs.length > 0 &&
    remainsTheirs.length > 0 &&
    JSON.stringify(remainsOurs) !== JSON.stringify(remainsTheirs)
  ) {
    return {
      reason:
        `database.md box "${title}": both sides replaced the same remains clause ` +
        'with different remainders; integrator reconciles what is left once',
    };
  }
  // Start from ours; base clauses theirs removed (and ours kept
  // verbatim) drop out, then theirs' added clauses insert at
  // their anchor: before the next theirs clause that survives, or
  // before the remains clause when the evidence preceded one.
  const clauses = ours.clauses.filter((c) => !removedTheirs.includes(c));
  for (const clause of addedTheirs) {
    if (clauses.includes(clause)) continue;
    const at = theirs.clauses.indexOf(clause);
    let anchor = -1;
    for (let i = at + 1; i < theirs.clauses.length && anchor < 0; i++) {
      anchor = clauses.indexOf(theirs.clauses[i] ?? '');
    }
    if (anchor < 0 && theirs.clauses.slice(at + 1).some((c) => REMAINS_RE.test(c))) {
      anchor = clauses.findIndex((c) => REMAINS_RE.test(c));
    }
    if (anchor < 0) clauses.push(clause);
    else clauses.splice(anchor, 0, clause);
  }
  return { box: { checked: ours.checked, id: ours.id ?? theirs.id, title, clauses, line: '' } };
}

const COUNTS_RE =
  /^\*\*Counts \(measured (\d{4}-\d{2}-\d{2})\):.*\*\*(?: <!-- req:([a-z0-9-]+) -->)?$/;
const COUNTS_PLACEHOLDER = '@@dockflow-database-counts@@';
const boxPlaceholder = (key: string) => `@@dockflow-database-box@@ ${key}`;

interface Skeleton {
  text: string;
  boxes: Map<string, Box>;
  countsDate: string | null;
  countsId: string | null;
  countsProse: string | null;
  duplicateTitle: string | null;
}

/**
 * Replace checkbox lines and the counts paragraph with
 * placeholders so the prose skeleton merges 3-way on its own.
 * The counts paragraph runs from the `**Counts …**` line to the
 * next blank line; its trailing prose (after the per-section
 * list) is kept aside for its own 3-way merge.
 */
function skeletonise(text: string): Skeleton {
  const lines = text.split('\n');
  const out: string[] = [];
  const boxes = new Map<string, Box>();
  let countsDate: string | null = null;
  let countsId: string | null = null;
  let countsProse: string | null = null;
  let duplicateTitle: string | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    const counts = COUNTS_RE.exec(line);
    if (counts) {
      countsDate = counts[1] ?? null;
      countsId = counts[2] ?? null;
      const paragraph = [line];
      while (i + 1 < lines.length && (lines[i + 1] ?? '').trim() !== '')
        paragraph.push(lines[++i] ?? '');
      const joined = paragraph.join(' ').replace(/\s*<!-- req:[a-z0-9-]+ -->/g, '');
      const proseAt = joined.search(/§\d+ \d+\/\d+\.\s/);
      countsProse =
        proseAt >= 0
          ? joined
              .slice(proseAt)
              .replace(/^§\d+ \d+\/\d+\.\s*/, '')
              .trim()
          : '';
      out.push(COUNTS_PLACEHOLDER);
      continue;
    }
    const box = parseBox(line);
    if (box) {
      if (boxes.has(boxKey(box))) duplicateTitle = box.title;
      boxes.set(boxKey(box), box);
      out.push(boxPlaceholder(boxKey(box)));
      continue;
    }
    out.push(line);
  }
  return { text: out.join('\n'), boxes, countsDate, countsId, countsProse, duplicateTitle };
}

/** Wrap units (kept whole) at the counts paragraph's width. */
function wrapUnits(units: string[], width = 72): string[] {
  const lines: string[] = [];
  let current = '';
  for (const unit of units) {
    if (current && current.length + 1 + unit.length > width) {
      lines.push(current);
      current = unit;
    } else {
      current = current ? `${current} ${unit}` : unit;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * The counts block recomputed from the merged checkboxes:
 * totals over every box, per-section checked/open under each
 * numbered `## N.` heading, prose carried through.
 */
function renderCounts(text: string, date: string, prose: string, id: string | null): string {
  let checked = 0;
  let open = 0;
  const sections: { n: string; checked: number; open: number }[] = [];
  let section: (typeof sections)[number] | null = null;
  for (const line of text.split('\n')) {
    const heading = /^## (\d+)\. /.exec(line);
    if (heading) {
      section = { n: heading[1] ?? '', checked: 0, open: 0 };
      sections.push(section);
      continue;
    }
    if (line.startsWith('## ')) section = null;
    const box = parseBox(line);
    if (!box) continue;
    if (box.checked) checked++;
    else open++;
    if (section) {
      if (box.checked) section.checked++;
      else section.open++;
    }
  }
  const units = [
    'Per',
    'section',
    '(checked/open):',
    ...sections.map(
      (s, i) => `§${s.n} ${s.checked}/${s.open}${i < sections.length - 1 ? ' ·' : '.'}`,
    ),
    ...prose.split(/\s+/).filter(Boolean),
  ];
  const carrier = id ? ` <!-- req:${id} -->` : '';
  return [
    `**Counts (measured ${date}): ${checked} checked / ${open} open / ${checked + open} total.**${carrier}`,
    ...wrapUnits(units),
  ].join('\n');
}

/**
 * Substitute merged checkbox lines back into the merged
 * skeleton. A base box the skeleton dropped while a side edited
 * it is delete/modify, even when its placeholder never survived.
 */
function substituteBoxes(
  skeletonText: string,
  b: Skeleton,
  o: Skeleton,
  t: Skeleton,
): { lines: string[] } | { reason: string } {
  const mergedTitles = new Set<string>();
  const outLines: string[] = [];
  for (const line of skeletonText.split('\n')) {
    if (line === COUNTS_PLACEHOLDER) {
      outLines.push(COUNTS_PLACEHOLDER);
      continue;
    }
    if (!line.startsWith('@@dockflow-database-box@@ ')) {
      outLines.push(line);
      continue;
    }
    const key = line.slice('@@dockflow-database-box@@ '.length);
    mergedTitles.add(key);
    const oursBox = o.boxes.get(key);
    const theirsBox = t.boxes.get(key);
    const baseBox = b.boxes.get(key);
    const title = (oursBox ?? theirsBox ?? baseBox)?.title ?? key;
    if (oursBox && theirsBox) {
      const merged = mergeBox(title, baseBox, oursBox, theirsBox);
      if ('reason' in merged) return { reason: merged.reason };
      outLines.push(renderBox(merged.box));
    } else if (oursBox ?? theirsBox) {
      // Present on one side only: an addition, or a deletion the
      // skeleton already decided. A kept-but-edited box whose
      // placeholder the other side deleted is delete/modify.
      const kept = oursBox ?? theirsBox;
      if (kept && baseBox && kept.line !== baseBox.line) {
        return {
          reason: `database.md box "${title}" was deleted on one side and edited on the other; integrator decides once`,
        };
      }
      if (kept) outLines.push(kept.line);
    }
  }
  // A base box the skeleton dropped while a side edited it is
  // delete/modify even when its placeholder never survived.
  for (const [key, baseBox] of b.boxes) {
    if (mergedTitles.has(key)) continue;
    const title = baseBox.title;
    const kept = o.boxes.get(key) ?? t.boxes.get(key);
    if (kept && kept.line !== baseBox.line) {
      return {
        reason: `database.md box "${title}" was deleted on one side and edited on the other; integrator decides once`,
      };
    }
  }
  return { lines: outLines };
}

/**
 * Merge the database checklist semantically (see header). A
 * conflict result names the exact box/prose disagreement; the
 * caller holds the tip for the integrator as with any conflict.
 */
export function mergeDatabaseRequirements(
  base: string,
  ours: string,
  theirs: string,
): DatabaseMergeResult {
  const [b, o, t] = [skeletonise(base), skeletonise(ours), skeletonise(theirs)];
  for (const side of [b, o, t]) {
    if (side.duplicateTitle) {
      return conflict(
        `database.md box title "${side.duplicateTitle}" appears twice on one side; ` +
          'req ids key the merge, integrator dedupes once',
      );
    }
  }
  const skeleton = mergeFileText(o.text, b.text, t.text);
  if (skeleton.kind === 'conflict') {
    return conflict(
      'database.md prose/structure changed on both sides differently (3-way conflict outside checkbox clauses and counts)',
    );
  }
  // Counts prose merges 3-way; the numbers themselves recompute.
  let prose = '';
  if (o.countsProse === t.countsProse) prose = o.countsProse ?? '';
  else if (o.countsProse === b.countsProse) prose = t.countsProse ?? '';
  else if (t.countsProse === b.countsProse) prose = o.countsProse ?? '';
  else {
    return conflict('database.md counts prose changed on both sides differently');
  }
  const date =
    [o.countsDate, t.countsDate, b.countsDate].filter(Boolean).sort().at(-1) ??
    new Date().toISOString().slice(0, 10);

  const substituted = substituteBoxes(skeleton.text, b, o, t);
  if ('reason' in substituted) return conflict(substituted.reason);
  const outLines = substituted.lines;
  const withBoxes = outLines.join('\n');
  const text = withBoxes.includes(COUNTS_PLACEHOLDER)
    ? withBoxes.replace(
        COUNTS_PLACEHOLDER,
        renderCounts(withBoxes, date, prose, o.countsId ?? t.countsId ?? b.countsId),
      )
    : withBoxes;
  return { kind: 'resolved', text };
}
