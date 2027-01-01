#!/bin/sh
# linuxdeploy $PATCHELF wrapper for the integrated Linux AppImage
# (issue #1953). linuxdeploy walks usr/lib in the AppDir and
# patchelf --set-rpath rewrites every ELF it finds, including the
# whole server-bundle resource tree: Bun, embedded Postgres,
# dugite, sharp and the other prebuilt sidecars. Those binaries
# already carry the rpaths their own layout needs (the same tree
# ships untouched in the headless archive and the .deb/.rpm), and
# rewriting them is not inert: run 53191437331 set rpath $ORIGIN
# on the arm64 Bun binary in the first linuxdeploy pass, then the
# GTK plugin pass failed deploying its dependencies with
# "Failed to run ldd: exited with code 1", skipping Publish.
# Server-bundle ELF therefore stays byte-identical: this wrapper
# succeeds without touching any target under a server-bundle/
# directory (--print-rpath prints nothing, which linuxdeploy
# reads as no rpath) and delegates everything else to the real
# patchelf the workflow installs. REAL_PATCHELF overrides the
# delegate for tests.
for arg in "$@"; do
  case "$arg" in
    */server-bundle/*) exit 0 ;;
  esac
done
exec "${REAL_PATCHELF:-patchelf}" "$@"
