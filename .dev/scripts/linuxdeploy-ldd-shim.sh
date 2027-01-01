#!/bin/sh
# linuxdeploy runs `ldd` on every ELF in the AppDir. The integrated
# server bundle ships self-contained sidecars (Bun, embedded
# Postgres, dugite, sharp) with their own libraries beside them;
# there is nothing for linuxdeploy to deploy for them, and `ldd`
# exits 1 on the static Bun binary, aborting the gtk plugin with
# `Failed to run ldd: exited with code 1` (run 53191437331).
# Report server-bundle files as not dynamic so linuxdeploy leaves
# them untouched; every other file gets the real ldd, so the main
# app's genuine library resolution is unaffected.
for arg in "$@"; do
  case "$arg" in
    */server-bundle/*)
      printf '\tnot a dynamic executable\n'
      exit 0
      ;;
  esac
done
exec /usr/bin/ldd "$@"
