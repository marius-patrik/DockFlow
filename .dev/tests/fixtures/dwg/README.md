# Real DWG fixture

`libredwg-line-2013.dwg` is a real DWG file (AC1027 / R2013,
37,961 bytes, SHA-256
`351a239cdae05894fe11863aabecfde171bd4d1758a3dd1c9868d8fe534fe6c1`)
used by Dockflow's DWG import verification
(`.dev/tests/unit/dwg-convert.test.ts`). It contains LINE geometry
in its ENTITIES section.

Provenance and licence: the file is `test/test-data/2013/Line.dwg`
from the GNU LibreDWG 0.15.9676 release tarball
(`libredwg-0.15.9676.tar.gz`, SHA-256
`5793277331c827256452b77225ab4b0be8885b43352dd8cb203b9b130f7c25af`,
the same pinned artifact `.dev/scripts/provision-tools.ts`
downloads for the Linux/macOS source build). GNU LibreDWG is
GPL-3.0-or-later; Dockflow is AGPL-3.0-only, so the fixture is
redistributed under compatible terms with this attribution.

`DOCKFLOW_DWG_FIXTURE=/path/to/other.dwg` points the verification
test at a different real DWG file; CI sets it to this fixture and
provisions `dwg2dxf` with the provision-tools mechanism.
