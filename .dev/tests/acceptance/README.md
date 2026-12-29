# Frozen acceptance tests

Written from spec (plans/PRD), not from implementation. `manifest.json`
pins SHA-256 of every `*.test.ts` here; `bun run verify` fails if a
hash differs. Changing a frozen test or the manifest is **risk tier 3**
(human-only decision, agent drafts) — see `.agents/notes/plans/autonomy.md`.
Implementers may add new acceptance files only with a manifest update
in the same tier-3 change.
