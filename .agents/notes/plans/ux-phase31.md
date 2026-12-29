# UX phase 31 — form summary adoption: connection, table, host forms

Contract for the §18 Forms P0 remainder in `.agents/notes/requirements/ux.md`:
phase 30 built the shared summary/required-mark components and wired
the auth dialog; this phase adopts them in the other multi-field
forms whose submit buttons silently disable instead of explaining.

## Problem

Three core forms disable their submit button while required fields
are empty, with no required marking and no explanation:

- Database **Add/Edit connection** — Save disabled until Name is
  typed; Host/Port/Database/Username (or the SQLite file) can be
  blank/invalid and only fail server-side.
- Database **Create table** — Create disabled until the table name
  and every column name are typed; which column is blank is unstated.
- **Manage SSH hosts** — Add disabled until Name + Hostname are
  typed; an out-of-range port silently falls back to 22.

Labels in the connection/table dialogs are also unassociated
(no `htmlFor`/`id`), so screen readers and click-to-focus miss them.

## Contract

- **Pure validators** (one function per file, unit-tested), each
  returning ordered `FormFieldError[]` via `collectFormErrors`:
  - `packages/client/src/components/database/validate-connection-draft.ts` — name
    always; sqlite: file; otherwise host, port (integer 1–65535),
    database, username. Password stays optional (blank keeps the
    current one on edit; passwordless local servers exist).
  - `packages/client/src/components/database/validate-create-table-draft.ts` — table
    name, then each blank column name in column order.
  - `packages/client/src/lib/validate-host-draft.ts` — name, hostname, port range.
  Messages come from the caller (localised), validators stay pure.
- **Wiring** (same pattern as phase 30 auth): required markers +
  `aria-required` + associated labels/ids on required fields;
  submit disabled only while busy; a failed submit shows
  `FormErrorSummary`, marks fields `aria-invalid` with inline
  messages, and focuses the first invalid field; fixing a field
  clears its error live. Test-connection validates the same way.
- New i18n keys EN/CS/SK: `formFieldRequired`, `formPortRange`.
- No new dependencies or settings; no profile special cases.

## Verification

Unit tests (`.dev/tests/unit/form-adoption.test.ts`): each validator's
required/range/order behaviour incl. sqlite vs server engines and
column ordering.
