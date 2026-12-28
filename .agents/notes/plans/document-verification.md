# Document §24 Verification — plan + contract

Slice 24 of the Document (Word) parity programme
(`.agents/notes/parity/document.md` §24), stacked on slice 23 (§23
Core Editing Engine). Form follows function: verification is a
mechanism, not a claim — every flipped parity box names its evidence.

## Contract (`src/lib/document/verification.ts`, pure, no server imports)

- **Fixture corpus**: `FIXTURE_CORPUS` — one deterministic fixture per
  parity section §1–§24, each with `id`, `section`, `title`,
  `features`, a Markdown `source` exercising the section, and
  `expectedText` markers that must survive conversion.
  `fixtureCoverage()` proves every section is covered exactly once
  (missing/duplicate sections reported, never silently dropped).
  Fixtures are generated from the manifest, so the corpus is
  reproducible in-repo; Word-authored binaries drop into the same
  manifest shape (`source` replaced by the authored file) without
  changing the harness.
- **Round-trip diff harness**: `canonicalizeXml()` normalises OOXML
  parts (attribute order, volatile `w:rsid*`/`w14:paraId`/`w14:textId`
  attributes, inter-tag whitespace, self-closing tags) so diffs are
  semantic, not serialisation noise. `diffXmlParts(before, after)`
  compares two part maps (docx = zip of XML parts) and reports
  added/removed/changed/unchanged parts, per-part element-count
  deltas and text added/removed, plus an overall `identical` verdict
  and similarity score. `scripts/document-verification.ts` drives the
  real chain: fixture Markdown → docx (pandoc) → Markdown → docx,
  unzips both docx files (JSZip) and XML-diffs them; text-marker loss
  fails the run.
- **Visual diff harness**: `diffPageImages(a, b, options)` compares
  two rendered page images as RGBA buffers (server PDF page vs Word
  PDF page): dimension check, differing-pixel count/ratio, mean
  absolute channel error, threshold verdict with a per-channel
  tolerance so anti-aliasing noise does not fail a page.
  `diffPageSets()` aligns page counts and reports per-page verdicts.
  Rendering both PDFs to pixels stays with the caller (server Typst
  PDF here, Word PDF supplied externally); the comparator is the
  shared, unit-tested core.
- **Named-verification gate**: `auditParityChecklist(markdown)` parses
  the parity checklist and flags every checked box whose line carries
  no named verification (unit test / fixture / manual check with a
  date / verified marker). A box flips only with named evidence;
  the audit makes violations enumerable instead of anecdotal.
- **Regression selection**: `selectRegressionSuites(changedFiles)`
  maps changed paths to the suites that must run on every engine
  change (document unit tests, document smoke, verification script,
  typecheck/lint for shared surfaces). Unknown engine paths fall back
  to the full document suite — fail closed, never skip.

## Surface

- `DocumentVerificationBar` (View menu toggle, EN/CS/SK): corpus
  coverage (sections covered/total), fixture list, and the
  named-verification rule for the current document session.
- `bun run scripts/document-verification.ts [--fixture <id>]`:
  corpus coverage + real pandoc docx round-trip XML diff per fixture
  + parity-checklist audit; non-zero exit on marker loss or missing
  section coverage.

## Honest limits

- Fixtures are manifest-generated, not yet Word-authored binaries;
  the manifest is the contract a Word-authored file joins.
- Visual diff compares pixels supplied by the caller; no Word
  renderer exists on the VM, so the Word side is an external input.
- The checklist audit reports pre-existing checked boxes without
  named evidence; fixing those annotations is follow-up, the gate
  itself is what §24 asks for.
