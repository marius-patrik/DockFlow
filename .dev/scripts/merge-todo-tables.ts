import { mergeTodoRowsThreeWay } from './merge-todo-rows-three-way';
import { mergeTodoRowsWithSections } from './merge-todo-rows-with-sections';
import { renumberPlanText } from './renumber-plan-text';
import { PLAN_SECTIONS } from './todo-table';

/** One canonical table: header (prose above the first table row) from
 * `headerText`. With base + theirs texts the rows merge 3-way (see
 * mergeTodoRowsThreeWay); with at most one extra text the rows are
 * canonicalised by item. Fused older tables and checklist tails below
 * the rows are dropped — their items survive as merged rows. */
export function mergeTodoTables(headerText: string, ...texts: string[]): string {
  const lines = headerText.split('\n');
  const tableHead = '| Item | Priority | Active | Branch | Files | Status/counts |';
  const tableSep = '|---|---|---|---|---|---|';
  const merged =
    texts.length >= 2
      ? mergeTodoRowsThreeWay(headerText, texts[0]!, texts.slice(1))
      : mergeTodoRowsWithSections([headerText, ...texts]);
  if (/^## TODO\s*$/m.test(headerText)) {
    const frontEnd = lines.findIndex((l) => /^## TODO\s*$/.test(l));
    const frontmatter = lines.slice(0, frontEnd).join('\n').trimEnd();
    const out = [frontmatter, ''];
    for (const section of PLAN_SECTIONS) {
      out.push(`## ${section}`, '', tableHead, tableSep);
      for (const m of merged.filter((r) => r.section === section))
        out.push(`| ${m.cells.join(' | ')} |`);
      out.push('');
    }
    return renumberPlanText(out.join('\n'));
  }
  const headerEnd = lines.findIndex((l) => /^\| (?:# \| )?Item \|/.test(l));
  const header = (headerEnd >= 0 ? lines.slice(0, headerEnd) : lines).join('\n').trimEnd();
  const rows = merged.map((m) => m.cells);
  return renumberPlanText(
    [header, '', tableHead, tableSep, ...rows.map((c) => `| ${c.join(' | ')} |`), ''].join('\n'),
  );
}
