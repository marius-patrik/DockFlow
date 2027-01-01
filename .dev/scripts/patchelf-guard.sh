#!/bin/sh
# linuxdeploy patchelf guard for the integrated Linux AppImage
# (issue #1953). Wired via linuxdeploy's $PATCHELF hook in
# .github/workflows/release.yml; DOCKFLOW_REAL_PATCHELF names the
# system patchelf every other call delegates to.
#
# Why: Tauri resources land in usr/lib/Dockflow/server-bundle, and
# linuxdeploy treats every ELF under usr/lib as a shared library:
# it ldd's each one and patchelf-rewrites its rpath to add $ORIGIN.
# The server bundle is a self-contained prebuilt tree (Bun,
# embedded Postgres, dugite, sharp...) that ships as-is in the
# headless archive and must keep its shipped rpaths. Rewriting is
# not merely useless there, it is destructive: patchelf 0.18
# --set-rpath '$ORIGIN' on the aarch64 Bun binary (64K-aligned
# EXEC) produces a binary whose loader segfaults, so the gtk
# plugin's second linuxdeploy pass died on server-bundle/bun with
# `Failed to run ldd: exited with code 1` (dev release run
# 53191437331, integrated linux-arm64) and the shipped AppImage
# Bun would not have started either. x64 Bun survives the same
# rewrite, which is why only linux-arm64 failed.
#
# So: rpath mutations inside server-bundle/ are refused (exit 0,
# file untouched); everything else -- --print-rpath anywhere, and
# --set-rpath on the app's own libraries -- delegates unchanged.
set -eu

case "${1:-}" in
  --set-rpath | --add-rpath | --remove-rpath)
    for target; do :; done
    case "$target" in
      */server-bundle/*)
        echo "patchelf-guard: not rewriting rpath in server-bundle sidecar: $target" >&2
        exit 0
        ;;
    esac
    ;;
esac

exec "${DOCKFLOW_REAL_PATCHELF:-patchelf}" "$@"
