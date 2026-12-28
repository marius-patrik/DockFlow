# Document §1 File / Backstage — slice 25

Stacked on slice24 (§24 Verification, PR #139). §1 was the largest open
section (51 open) once §19–§24 landed in sequence, so slice25 returns
top-down per the parity rule.

## Built

- Engine `src/lib/document/backstage.ts` (pure, junk-tolerant):
  recent documents (pin/remove/clear, pinned-first), open modes
  (edit/read-only/copy/protected), document properties (9 standard
  fields), typed custom properties (text/number/date/yes-no with
  validation), advanced statistics, Inspect Document (comments,
  revisions, hidden text, headers/footers, custom XML, personal
  info), remove-personal-information, AutoRecover snapshots
  (upsert/prune/restore-needed), version history (add/preview/
  restore/compare), mark-as-final, template registry + search +
  categories + .dotx/.dotm user-template registration, PDF export
  options validation, close-prompt decision, Tell Me command search,
  plain-text encoding selection.
- Bar `DocumentBackstageBar.tsx` wired into the View submenu in
  `WysiwygEditor`: open local .txt/.md/.html with encoding, Save a
  Copy (HTML download), 30s AutoRecover snapshot to localStorage,
  versions/recent/properties persisted per account browser storage,
  mark-as-final + read-only/protected actually set editor editable,
  links into Formats (compatibility), Accessibility, Print,
  Collaboration (Share) and Macros (Trust Center) bars, Tell Me
  search executing those bar opens.
- i18n EN/CS/SK together (58 keys each).
- Unit `tests/unit/document-backstage.test.ts` 16/16.

## Parity

512/277 → **535 checked / 254 open** (23 §1 boxes flipped, each with
named verification note). Template search/categories done; preview
thumbnails still open (noted inline, box left unchecked).

## Honest gaps left in §1

Open from server storage, repair-open, Save/Save As in place (server
persistence), encrypt/signatures, XPS, handouts, account panel,
Options dialogs beyond Trust Center link, Quick Access Toolbar,
ribbon display options, Help. Next slice continues §1 or §9 Review
(32 open) / §14 Tables (26 open) by open count.
