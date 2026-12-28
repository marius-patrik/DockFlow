#!/bin/sh
# Local half of automatic branch hygiene (Patrik 2026-12-28).
# Runs from a dedicated clean runner worktree pinned to origin/dev,
# never the live (possibly dirty/behind) checkout, and self-updates
# before each run so merged hygiene fixes apply without a restart.
set -eu
REPO=/home/hatch/workspace/projects/dockflow
RUNNER=/home/hatch/workspace/projects/dockflow-wt/branch-hygiene-runner
export PATH=/opt/hatch-image/bin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
export HOME=/home/hatch

# Parallel agents fetch too; ref-lock races are transient.
git -C "$REPO" fetch --prune origin '+refs/heads/*:refs/remotes/origin/*' ||
  { sleep 5; git -C "$REPO" fetch --prune origin '+refs/heads/*:refs/remotes/origin/*' || true; }
if [ ! -e "$RUNNER/.git" ]; then
  mkdir -p "$(dirname "$RUNNER")"
  git -C "$REPO" worktree add --detach "$RUNNER" origin/dev
fi
# Runner is dedicated and disposable: always exactly origin/dev.
git -C "$RUNNER" reset --hard origin/dev >/dev/null
exec bun "$RUNNER/scripts/branch-hygiene.ts" --apply "$@"
