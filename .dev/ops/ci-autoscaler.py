#!/usr/bin/env python3
"""Derives from canonical .dev/ci-runners/autoscaler.py — do not edit logic here."""
import pathlib, runpy
runpy.run_path(str(pathlib.Path(__file__).parent.parent / "ci-runners" / "autoscaler.py"), run_name="__main__")
