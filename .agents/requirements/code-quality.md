# Code quality — current state + refactor queue <!-- req:code-quality-0001 -->

Rules are in `.agents/AGENTS.md` (binding): DRY, self-explanatory <!-- req:code-quality-0002 -->
names, one function per file, file named same as function, no generic
utils/helpers/misc files, clean minimal code. Size limits warn only;
one function per file is enforced. No ratchets, baselines or budgets:
defect counts (any/as/suppressions, silent-disabled, raw inputs,
profile-identity branches, styling literals, contrast) are zero in CI.
Measure and report real numbers; a nonzero count is a TODO item.

## Largest first-party files (measured 2026-12-29, excl. vendor/ui) <!-- req:code-quality-0003 -->

<!-- req:code-quality-0004 -->

| File | Lines | Next split |
| --- | ---: | --- |
| `packages/client/src/components/database/rows-tab.tsx` | 1335 | Row grid / cell editors / toolbar contributions | <!-- req:code-quality-0008 -->
| `plugins/explorer/components/FileTree.tsx` | 1088 | Tree rows / drag-drop / context actions | <!-- req:code-quality-0009 -->
| `plugins/terminal/components/TerminalPanel.tsx` | 1028 | Session tabs / xterm wiring / contributions | <!-- req:code-quality-0010 -->
|  | 949 | Node/edge components, inspector | <!-- req:code-quality-0011 -->
| `plugins/browser/components/BrowserPanel.tsx` | 919 | Tab strip / nav contributions / find bar | <!-- req:code-quality-0012 -->
| `plugins/git/components/GitPanel/part-02.tsx` | 890 | Change list / diff / commit form | <!-- req:code-quality-0013 -->
| `plugins/git/components/SourceControl.tsx` | 853 | Shared with Git panel; extract row + actions | <!-- req:code-quality-0014 -->
| `plugins/document/components/document/DocumentBackstageBar.tsx` | 846 | Backstage sections per component | <!-- req:code-quality-0015 -->
| `packages/client/src/components/video/VideoConvertSection/part-02.tsx` | 834 | Convert options per component | <!-- req:code-quality-0016 -->
| `plugins/slide/components/slide/SlideParagraphSection.tsx` | 834 | Paragraph controls per component | <!-- req:code-quality-0017 -->

Locale data (`packages/client/src/i18n/*/part-*.ts`, ~840 lines each) is data, not <!-- req:code-quality-0005 -->
logic; split per namespace when touched. Split oversized files when
next touched, one panel/domain per change, behaviour identical,
verified by the existing .dev/tests/smokes for that surface. Refactors are
BACKLOG under the TODO freeze unless they fix a TODO defect.

## Naming <!-- req:code-quality-0006 -->

Vague exported names to fix when touched: `t` in <!-- req:code-quality-0007 -->
`packages/server/src/procedure.ts` (tRPC convention; rename to
`procedureBuilder`), `getDb` in  (rename
`openDatabase`). `cn` (package) and `X` icon export (lucide name) are
fine. User-visible naming is Agent and Preferences/Appearance;
internal ids stay stable across renames.
