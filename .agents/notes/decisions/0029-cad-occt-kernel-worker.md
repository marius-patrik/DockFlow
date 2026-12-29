# ADR-0029: CAD kernel — server-native OpenCascade worker

Status: Accepted 2026-12-27 (the maintainer chose the recommended Fusion stack:
OpenCascade native + planegcs solver + CalculiX; three.js viewport).

## Decision

The CAD editor's B-rep kernel is OpenCascade (OCCT) running server-side
in a crash-isolated worker process (`packages/server/src/cad/kernel.py`, OCP bindings in
`~/workspace/tools/cad-venv`), spoken to over JSON lines from
`packages/server/src/cad-kernel.ts`. The design document is a feature program
(sketch + extrude features, `packages/client/src/lib/cad-types.ts`) persisted per account
in `cad_designs`; geometry, tessellation, mass properties and STEP
import/export are computed by the kernel on recompute and never stored.
The client panel (`cad`) renders the tessellated mesh with three.js and
captures sketch input only. Every `cad.*` tRPC procedure is auto-exposed
as an MCP tool (ADR-0028), so agents model with exactly human control.

## Consequences

- Kernel install is a server venv (`cadquery-ocp` wheel); `TMPDIR` and
  pip cache must live under `~/workspace/tools/` because `/tmp` is a
  512 MB tmpfs. `.dev/ops/ensure-stack.sh` recovery must reinstall it after a
  VM replacement (follow-up).
- A kernel crash or timeout fails one recompute with a named error; the
  API process and document stay intact. Worker restarts lazily.
- Sketch constraint solving (planegcs), fillets/booleans beyond
  join/cut, assemblies, FEA (CalculiX) and CAM land in later slices
  against `.agents/notes/requirements/fusion360.md`.
