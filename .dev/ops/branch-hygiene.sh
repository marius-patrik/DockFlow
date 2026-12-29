#!/bin/sh
# Local half of automatic branch hygiene (Patrik 2026-12-28).
# Runs from a dedicated clean runner worktree pinned to origin/dev,
# never the live (possibly dirty/behind) checkout, and self-updates
# before each run so merged hygiene fixes apply without a restart.
set -eu
# Anyone-safe paths: derive from this script's location
# (<repo>/.dev/ops/branch-hygiene.sh, repo at <home>/workspace/projects/<repo>),
# every value env-overridable.
SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
CHECKOUT=$(dirname -- "$(dirname -- "$SCRIPT_DIR")")
# The timer executes the runner worktree's copy
# (<projects>/dockflow-wt/branch-hygiene-runner/.dev/ops/…); the main
# checkout is its sibling <projects>/dockflow. Running the main
# checkout's copy directly works too.
case "$CHECKOUT" in
  */dockflow-wt/branch-hygiene-runner)
    PROJECTS=$(dirname -- "$(dirname -- "$CHECKOUT")")
    REPO=${DOCKFLOW_REPO:-$PROJECTS/dockflow}
    RUNNER=${DOCKFLOW_BRANCH_HYGIENE_RUNNER:-$CHECKOUT}
    ;;
  *)
    REPO=${DOCKFLOW_REPO:-$CHECKOUT}
    RUNNER=${DOCKFLOW_BRANCH_HYGIENE_RUNNER:-$(dirname -- "$REPO")/dockflow-wt/branch-hygiene-runner}
    ;;
esac
export PATH=${DOCKFLOW_PATH:-/opt/hatch-image/bin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin}
# Repo at <home>/workspace/projects/<repo>.
export HOME=${DOCKFLOW_HOME:-$(CDPATH= cd -- "$REPO/../../.." && pwd)}

# Parallel agents fetch too; ref-lock races are transient.
git -C "$REPO" fetch --prune origin '+refs/heads/*:refs/remotes/origin/*' ||
  { sleep 5; git -C "$REPO" fetch --prune origin '+refs/heads/*:refs/remotes/origin/*' || true; }
if [ ! -e "$RUNNER/.git" ]; then
  mkdir -p "$(dirname "$RUNNER")"
  git -C "$REPO" worktree add --detach "$RUNNER" origin/dev
fi
# Runner is dedicated and disposable: always exactly origin/dev.
git -C "$RUNNER" reset --hard origin/dev >/dev/null
exec bun "$RUNNER/.dev/scripts/branch-hygiene.ts" --apply "$@"
