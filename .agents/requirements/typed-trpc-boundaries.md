# Typed tRPC boundaries — requirements <!-- req:typed-trpc-boundaries-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. <!-- req:typed-trpc-boundaries-0002 -->

## Contract <!-- req:typed-trpc-boundaries-0003 -->

- `AppRouter` (`packages/server/src/trpc.ts`) is the single source of truth for every <!-- req:typed-trpc-boundaries-0004 -->
  client↔server shape. Clients use the inferred client from
  `useTRPCClient()` / `useTRPC()` (`packages/client/src/lib/trpc.ts`); domain type aliases
  derive from `RouterInputs` / `RouterOutputs` (re-exported from
  `packages/client/src/lib/trpc.ts`), never from hand-written structural mirrors.
- A router shape change is a compile error at every client call site in the <!-- req:typed-trpc-boundaries-0005 -->
  same change. Casts of the tRPC client (`as unknown as XClient`,
  `asDocumentClient`, …) stay deleted.
- Every server procedure input is a zod schema. Opaque JSON blobs <!-- req:typed-trpc-boundaries-0006 -->
  (layouts, settings, profile layers, document `doc`, chat `parts`,
  database cell values) use the bounded-JSON schemas in
  `packages/server/src/bounded-json.ts`: JSON values only, bounded depth, bounded
  key/string/array sizes, bounded serialized bytes — validated at the
  boundary before any handler logic runs.
- Client-side mirrors of server data (localStorage) validate with zod on <!-- req:typed-trpc-boundaries-0007 -->
  read and fall back to empty/null on mismatch.

## Scope of this change <!-- req:typed-trpc-boundaries-0008 -->

- Deleted: `BrowserRouterClient` + `browserClient()` <!-- req:typed-trpc-boundaries-0009 -->
  (`packages/client/src/lib/browser-client.ts` now only derives entry types),
  `DocumentTrpcClient` + `asDocumentClient()` (`packages/client/src/lib/document.ts`),
  `PdfTrpcClient` + `asPdfClient()` (`packages/client/src/lib/pdf.ts`),
  `KeychainClient` (`packages/client/src/lib/keychain-vault.ts`; `ItemCreateInput` derives
  from router inputs). Panels call the inferred client directly.
- `VaultRecord` / `VaultItemRecord` / `KdfParams` (`packages/client/src/lib/keychain-types.ts`) <!-- req:typed-trpc-boundaries-0010 -->
  and `PdfAnnotation` / `PdfRect`, `DocumentStateData` page-setup/comments,
  browser entry types derive from router outputs/inputs.
- Server inputs tightened from `z.unknown()` / unbounded records to <!-- req:typed-trpc-boundaries-0011 -->
  bounded-JSON schemas: `layouts.save`, `settings.save`, `profiles.sync`
  layers, `document.state.save` doc, `chat.messages` parts,
  `db` row values/pk.
