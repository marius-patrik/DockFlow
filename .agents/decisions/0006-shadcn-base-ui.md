# ADR-0006: shadcn/ui on Base UI (Nova), Tailwind 4

- Status: Accepted 2026-12-27
- Date: 2026-12-27 (backfilled from AGENTS.md/README/git history)

## Context

The maintainer asked for all shadcn components. Registry has 65; under Base UI, `sonner` is superseded by `toast` and `form` by `field`.

## Decision

shadcn Base UI Nova, 63/65 components installed via CLI (the maintainer: 'Leave as is, 63 is fine'), Tailwind 4. Plus vendor libraries: Hairline UI 319/343 (24 Pro missing) and React Bits 242 variants, lint-exempt.

## Consequences

Consistent primitives + parametric theming via CSS vars. Base UI quirks bite: trigger wrappers overwrite `data-slot` (target `data-sidebar` etc.), `Menu.Group` wrapping required, `data-horizontal:` variants.
