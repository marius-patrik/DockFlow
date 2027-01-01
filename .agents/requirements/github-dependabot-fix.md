# Dependabot fix PR (Repository slice 44) <!-- req:github-dependabot-fix-0001 -->

Preserved contract detail (former plan: github-dependabot-fix.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:github-dependabot-fix-0002 -->

Contract: from an open Dependabot alert, create a fix pull request <!-- req:github-dependabot-fix-0003 -->
in-app. GitHub has no "create Dependabot PR" API for user tokens, so
Dockflow does what Dependabot would: bump the vulnerable dependency
in its manifest to the alert's first patched version on a new branch
and open a PR against the default branch.

- Pure engine `packages/lib/src/github-dependabot-fix.ts`: <!-- req:github-dependabot-fix-0004 -->
  `bumpManifestDependency({ ecosystem, manifestPath, content, packageName, patchedVersion })`
  returns `{ content, from, to }` or a refusal reason. Supported
  manifests: `package.json` (npm; dependencies/dev/peer/optional/
  overrides, `^`/`~` prefix preserved), `requirements*.txt` (pip;
  `==` pin rewritten, unpinned/range lines become `==patched`),
  `Cargo.toml` (rust; string or `{ version = "…" }`, prefix kept),
  `go.mod` (go; `require` line, `v` prefix added), `Gemfile`
  (rubygems; version constraint rewritten to `~> patched`),
  `composer.json` (composer; `^` prefix preserved). Anything else
  refuses with a plain reason — never a silent no-op.
- `dependabotFixBranchName(packageName, patchedVersion)` — <!-- req:github-dependabot-fix-0005 -->
  `dockflow/dependabot-<slug>-<version>`, git-ref safe.
- `dependabotFixPrText(alert)` — PR title/body naming package, <!-- req:github-dependabot-fix-0006 -->
  vulnerable range, patched version, GHSA/CVE and alert number.
- Server `githubDependabotCreateFixPr` (auto-MCP): re-fetches the <!-- req:github-dependabot-fix-0007 -->
  alert server-side (never trusts client package/version), requires
  state `open` + first patched version + manifest path, reads the
  manifest on the default branch, bumps via the engine, creates the
  branch from the default-branch head (existing branch → refusal
  naming it), commits the manifest on that branch, opens the PR.
  Returns `{ number, url, branch, from, to }`.
- Panel: open Dependabot alerts get a "Create fix PR" button next to <!-- req:github-dependabot-fix-0008 -->
  Dismiss; success toast names the PR number. EN/CS/SK.
- Lockfiles are not regenerated (no package manager runs server-side); <!-- req:github-dependabot-fix-0009 -->
  the PR body states that CI/install will refresh them. Transitive
  dependencies whose manifest entry is absent refuse plainly.
