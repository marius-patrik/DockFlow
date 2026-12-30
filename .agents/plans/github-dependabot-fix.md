# Dependabot fix PR (Repository slice 44)

Contract: from an open Dependabot alert, create a fix pull request
in-app. GitHub has no "create Dependabot PR" API for user tokens, so
Dockflow does what Dependabot would: bump the vulnerable dependency
in its manifest to the alert's first patched version on a new branch
and open a PR against the default branch.

- Pure engine `packages/client/src/lib/github-dependabot-fix.ts`:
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
- `dependabotFixBranchName(packageName, patchedVersion)` —
  `dockflow/dependabot-<slug>-<version>`, git-ref safe.
- `dependabotFixPrText(alert)` — PR title/body naming package,
  vulnerable range, patched version, GHSA/CVE and alert number.
- Server `githubDependabotCreateFixPr` (auto-MCP): re-fetches the
  alert server-side (never trusts client package/version), requires
  state `open` + first patched version + manifest path, reads the
  manifest on the default branch, bumps via the engine, creates the
  branch from the default-branch head (existing branch → refusal
  naming it), commits the manifest on that branch, opens the PR.
  Returns `{ number, url, branch, from, to }`.
- Panel: open Dependabot alerts get a "Create fix PR" button next to
  Dismiss; success toast names the PR number. EN/CS/SK.
- Lockfiles are not regenerated (no package manager runs server-side);
  the PR body states that CI/install will refresh them. Transitive
  dependencies whose manifest entry is absent refuse plainly.
