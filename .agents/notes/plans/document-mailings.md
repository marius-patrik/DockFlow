# Document §8 Mailings — contract

Engine `packages/client/src/lib/document/mailings.ts` (pure, junk-tolerant):
recipient tables (fields + records + included flags), CSV/TSV parse
(quoted cells), sort/filter (field/operator/value, AND/OR),
duplicates, validation (missing name/address/email shape), match-fields
mapping onto canonical address fields, address block + greeting line
composition, merge-field template rendering (`«Field»` and
`{{Field}}`), rules (If…Then…Else, Next Record, Skip Record If,
Merge Record #), finish merge to per-record documents, envelope and
label catalogues with geometry. Server `document.mailings.*`
(auto-MCP): catalogue, parseRecipients, validate, preview, merge,
envelope, labels. Panel: Mailings bar (wizard steps, recipients,
fields, preview navigation, envelopes/labels). No new dependencies,
no profile special cases. Email sending/print are status-only
(no mail transport in Dockflow); merged output is documents/text.
