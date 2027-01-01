# Document requirements — §8 Mailings <!-- req:document-mailings-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:document-mailings-0002 -->
parity state and open clauses live in [document.md](document.md)
(§8 Mailings). No profile special cases.

Engine `packages/client/src/lib/document/mailings.ts` (pure, junk-tolerant): <!-- req:document-mailings-0003 -->
recipient tables (fields + records + included flags), CSV/TSV parse
(quoted cells), sort/filter (field/operator/value, AND/OR),
duplicates, validation (missing name/address/email shape), match-fields
mapping onto canonical address fields, address block + greeting line
composition, merge-field template rendering (`«Field»` and
`{{Field}}`), stateless rules (If…Then…Else, Skip Record If,
Merge Record #), finish merge to per-record documents, envelope and
label catalogues with geometry. Stateful rules engine
`plugins/document/functions/mailings-rules.ts` (2026-12-30):
Ask (prompted once, sets bookmark), Fill-in (per document),
Set Bookmark/Ref, Merge Sequence #, Next Record (consumes the
next included record into the same document), Next Record If —
answers are caller-supplied maps, defaults and named `unanswered`
prompts, no prompting UI in the engine. Server
`document.mailings.*` (auto-MCP): catalogue, parseRecipients,
validate, preview, merge, prompts, mergeWithRules, envelope,
labels. Panel: Mailings bar (wizard steps, recipients,
`{{Field}}`), rules (If…Then…Else, Next Record, Skip Record If,
Merge Record #), finish merge to per-record documents, saved main-document ↔ data-source link (reopen prompt decision, field drift, refresh/relink, remove merge data) in `mailings-data-source-link.ts`, envelope and
label catalogues with geometry. Server `document.mailings.*`
label catalogues with geometry. Finish-merge dispatch plans
(`mailings-finish.ts`, pure): print record range
(all/current/from–to/custom over included positions, copies +
collation order) and email messages (To field, per-record subject,
HTML/attachment/plain placement, named missing/invalid-To refusals,
duplicate-recipient report); plans only, `dispatch: 'planned'`. Server `document.mailings.*`
label catalogues with geometry. Docx field engine
`plugins/document/functions/mailings-docx-fields.ts` (pure):
MERGEFIELD/ADDRESSBLOCK/GREETINGLINE instruction parse/format with
switches, template ↔ field markers, w:fldSimple and complex-field
document.xml extraction, \b/\f affixes and \*/\#/\@ formatting
pictures, unknown-field check; unsupported fields/switches refused
by name. Server `document.mailings.*`
label catalogues with geometry. Update Labels propagation
(`mailings-update-labels.ts`): the source label body (leading Next
Record markers stripped) propagates to every other label behind a
Next Record marker, with a stale/already-current report; an empty
source leaves the sheet untouched, and `advanceRecord: false`
produces a full page of the same label. Server `document.mailings.*`
label catalogues with geometry. Wizard state machine (`mailings-wizard.ts`): six steps with named per-step blockers (starting document, recipients/included, merge fields, preview recheck), free revisits up to the furthest step, forward jumps stopping at the first blocked step, and finish readiness; a normal document skips merge gates. Server `document.mailings.*`
label catalogues with geometry. `mailings-return-address.ts` resolves
the return address (omit > explicit > user-info default). Server `document.mailings.*`
label catalogues with geometry. Auto-check engine
`mailings-check.ts` (pure): template-field extraction, simulated
merge error report (unknown fields, blank used values, validation;
excluded/SkipIf records counted, not flagged), wrapping
diacritic-folded find-in-preview. Server `document.mailings.*`
label catalogues with geometry. Update Labels engine
`mailings-labels.ts` (pure): source label propagates to all labels
with `{{NextRecord}}` markers (idempotent), sheet render advances
one included recipient per marker, honouring Skip Record If. Server `document.mailings.*`
label catalogues with geometry. Address Block / Greeting Line format
options engine `mailings-address-block.ts` (pure): name formats
(title/first/last orders, none), company toggle, country
never/always/if-different-from-home, postal-city vs city-state-postal
city line, greeting formats with invalid-name fallback; defaults
match the base composition. Server `document.mailings.*`
label catalogues with geometry. Preview navigation engine
`mailings-preview.ts` (pure): first/previous/next/last and go-to
over included records only, clamped at both ends, stale or excluded
current index snaps to the nearest included record. Server
`document.mailings.*`
(auto-MCP): catalogue, parseRecipients, validate, preview, merge,
envelope, labels. Return-address default engine
`plugins/document/functions/mailings-return-address.ts` (pure,
junk-tolerant): user-info normalisation, structured/free-text
composition, omit > override > saved-default > user-info precedence,
remember-default, named gaps. Panel: Mailings bar (wizard steps,
recipients, edit-recipient-list sort/filter/duplicates/find over
`mailings-bar.ts`, fields, preview navigation + find-in-preview +
auto-check report, envelopes/labels). No new
dependencies, no profile special cases. Email sending/print are status-only
(no mail transport in Dockflow); merged output is documents/text.

Envelopes & labels depth engine <!-- req:document-mailings-0004 -->
`plugins/document/functions/mailings-envelope-labels.ts` (pure,
junk-tolerant, millimetres): envelope options normalisation (size,
delivery/return fonts and explicit-or-auto positions, omit-return,
feed method + clockwise rotation) with named option issues, envelope
layout boxes, return-address default composed from user info,
add-envelope section plan (envelope section at document start, body
section follows), label-options catalogue lookup by vendor/product,
custom label geometry (page size, printer type, margins, label size,
horizontal/vertical pitch, columns/rows) with named fit issues and
conversion to a catalogue label size only when it fits, label
placements across pages including a partial-sheet start cell,
update-labels propagation of the first label/template to every cell,
and a new-document-from-labels pagination plan. Dialogs, rendering
and printing remain with the panel/print layers.
