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
| `packages/client/src/components/database/rows-tab.tsx` | 1335 | Row grid / cell editors / toolbar contributions |
| `packages/client/src/components/FileTree.tsx` | 1088 | Tree rows / drag-drop / context actions |
| `packages/client/src/panels/TerminalPanel.tsx` | 1025 | Session tabs / xterm wiring / contributions |
| `packages/client/src/panels/FlowPanel/part-01.tsx` | 949 | Node/edge components, inspector |
| `packages/client/src/panels/BrowserPanel.tsx` | 919 | Tab strip / nav contributions / find bar |
| `packages/client/src/panels/GitPanel/part-02.tsx` | 890 | Change list / diff / commit form |
| `packages/client/src/components/SourceControl.tsx` | 853 | Shared with Git panel; extract row + actions |
| `packages/client/src/components/document/DocumentBackstageBar.tsx` | 846 | Backstage sections per component |
| `packages/client/src/components/video/VideoConvertSection/part-02.tsx` | 834 | Convert options per component |
| `packages/client/src/components/slide/SlideParagraphSection.tsx` | 834 | Paragraph controls per component |

Locale data (`packages/client/src/i18n/*/part-*.ts`, ~840 lines each) is data, not <!-- req:code-quality-0005 -->
logic; split per namespace when touched. Split oversized files when
next touched, one panel/domain per change, behaviour identical,
verified by the existing .dev/tests/smokes for that surface. Refactors are
BACKLOG under the TODO freeze unless they fix a TODO defect.

## Naming <!-- req:code-quality-0006 -->

Vague exported names to fix when touched: `t` in <!-- req:code-quality-0007 -->
`packages/server/src/procedure.ts` (tRPC convention; rename to
`procedureBuilder`), `getDb` in `packages/client/src/db/index.ts` (rename
`openDatabase`). `cn` (package) and `X` icon export (lucide name) are
fine. User-visible naming is Agent and Preferences/Appearance;
internal ids stay stable across renames.
