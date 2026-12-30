# Document requirements — §8 Mailings

Status: implemented. This file is the module contract code links to;
parity state and open clauses live in [document.md](document.md)
(§8 Mailings). No profile special cases.

Engine `packages/client/src/lib/document/mailings.ts` (pure, junk-tolerant):
recipient tables (fields + records + included flags), CSV/TSV parse
(quoted cells), sort/filter (field/operator/value, AND/OR),
duplicates, validation (missing name/address/email shape), match-fields
mapping onto canonical address fields, address block + greeting line
composition, merge-field template rendering (`«Field»` and
`{{Field}}`), rules (If…Then…Else, Next Record, Skip Record If,
Merge Record #), finish merge to per-record documents, envelope and
label catalogues with geometry. Address Block / Greeting Line format
options engine `mailings-address-block.ts` (pure): name formats
(title/first/last orders, none), company toggle, country
never/always/if-different-from-home, postal-city vs city-state-postal
city line, greeting formats with invalid-name fallback; defaults
match the base composition. Server `document.mailings.*`
(auto-MCP): catalogue, parseRecipients, validate, preview, merge,
envelope, labels. Panel: Mailings bar (wizard steps, recipients,
fields, preview navigation, envelopes/labels). No new dependencies,
no profile special cases. Email sending/print are status-only
(no mail transport in Dockflow); merged output is documents/text.
