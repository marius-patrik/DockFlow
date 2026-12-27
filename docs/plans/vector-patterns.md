# Vector slice 24 — §8 Patterns

Contract: pattern swatches as fill/stroke with independent tile transform
(tilde-drag equivalent: transform-pattern-only), Pattern Options (tile type
grid / brick by row / brick by column / hex by column / hex by row, tile
width/height, overlap), pattern editing mode options (dim copies, show tile
edge, copies count, fade), pattern maker from selection + tile bounds object,
pattern libraries (built-in sets, open/save), Transform-dialog pattern-only
move/rotate/scale, expand pattern fill to objects, pattern swatch update
propagating to artwork.

Model: `PatternPaint` gains optional `tileType`, `tileWidth`, `tileHeight`,
`overlapFront`, `swatchId`, `artwork` (node snapshot for maker patterns),
`scaleX`/`scaleY`, `editing` options. Absent = legacy motif tile, byte-stable.
Engine `src/lib/illustrator/patterns.ts` pure; renderer sampling in
`paintColorAt` honours tile type offsets; SVG `<pattern>` carries tile size +
exact `data-dockflow-pattern` for lossless re-import. Server
`illustrator.pattern*` procedures auto-project as MCP. Panel: Pattern editor
in Appearance paint editor. No new dependencies, no profile special cases.
