#!/usr/bin/env python3
"""Derives from canonical .dev/ci-runners/autoscaler.py — do not edit logic here."""
import importlib.util, pathlib

_spec = importlib.util.spec_from_file_location(
    "dockflow_ci_autoscaler",
    pathlib.Path(__file__).parent.parent / "ci-runners" / "autoscaler.py",
)
_mod = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_mod)
globals().update(_mod.__dict__)

if __name__ == "__main__":
    _mod.main()
