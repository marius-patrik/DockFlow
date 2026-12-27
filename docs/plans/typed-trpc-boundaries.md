# Typed tRPC boundaries — plan & contract

Status: implemented 2026-12-27 (CODE-REVIEW High 27 / refactor 7).

## Contract

- `AppRouter` (`src/server/trpc.ts`) is the single source of truth for every
  client↔server shape. Clients use the inferred client from
  `useTRPCClient()` / `useTRPC()` (`src/lib/trpc.ts`); domain type aliases
  derive from `RouterInputs` / `RouterOutputs` (re-exported from
  `src/lib/trpc.ts`), never from hand-written structural mirrors.
- A router shape change is a compile error at every client call site in the
  same change. Casts of the tRPC client (`as unknown as XClient`,
  `asDocumentClient`, …) stay deleted.
- Every server procedure input is a zod schema. Opaque JSON blobs
  (layouts, settings, profile layers, document `doc`, chat `parts`,
  database cell values) use the bounded-JSON schemas in
  `src/server/bounded-json.ts`: JSON values only, bounded depth, bounded
  key/string/array sizes, bounded serialized bytes — validated at the
  boundary before any handler logic runs.
- Client-side mirrors of server data (localStorage) validate with zod on
  read and fall back to empty/null on mismatch.

## Scope of this change

- Deleted: `BrowserRouterClient` + `browserClient()`
  (`src/lib/browser-client.ts` now only derives entry types),
  `DocumentTrpcClient` + `asDocumentClient()` (`src/lib/document.ts`),
  `PdfTrpcClient` + `asPdfClient()` (`src/lib/pdf.ts`),
  `KeychainClient` (`src/lib/keychain-vault.ts`; `ItemCreateInput` derives
  from router inputs). Panels call the inferred client directly.
- `VaultRecord` / `VaultItemRecord` / `KdfParams` (`src/lib/keychain-types.ts`)
  and `PdfAnnotation` / `PdfRect`, `DocumentStateData` page-setup/comments,
  browser entry types derive from router outputs/inputs.
- Server inputs tightened from `z.unknown()` / unbounded records to
  bounded-JSON schemas: `layouts.save`, `settings.save`, `profiles.sync`
  layers, `document.state.save` doc, `chat.messages` parts,
  `db` row values/pk.
