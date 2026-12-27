# Image slice 23 — Import workflows (§38)

Contract for parity §38. No new dependencies, no profile special cases.
Compound boxes stay unchecked until every clause verifies. All decode /
rasterise / transform work is server-side; the client only sends bytes
(file picker, drag-drop, clipboard read) or a URL.

## Shape

- `src/lib/image-import.ts` — pure catalogue + planners:
  - Import-source catalogue as data: OS drag-drop, Explorer panel,
    Browser panel, clipboard, URL, Place Embedded, Place Linked, load
    files into stack, video frames to layers, scanner/camera,
    PDF/EPS/SVG placement, Illustrator clipboard paste, screenshot
    paste. Each entry: id, label, detail, honest status
    (`available`/`status`), backing procedure. Diacritics-folded search.
  - `classifyDrop(names, target)` — per-file action for a drop onto the
    canvas (`place`) vs outside a document (`open`): format registry
    decides open/place vs `status` (status-only formats) vs `reject`
    (unknown extension), with a plain message.
  - Place transform math: `placeTransform(source, canvas, options)` —
    Photoshop behaviour: scale down to fit the canvas, never upscale by
    default; explicit scale % / width / height, rotation, anchor
    (centre default, 9-point), x/y offset. Returns the placed rect +
    effective scale. Junk values clamp; non-positive sizes refuse.
  - Rasterisation options: `rasterisePlan(kind, options)` for
    PDF/EPS/SVG — page, dpi (clamped 9–2400), anti-alias, crop box
    (media/crop/trim/bleed/art), output pixel size from point size ×
    dpi/72 (SVG: intrinsic size × scale or dpi/96). EPS is status
    (no Ghostscript on the server — stated, never faked).
  - Clipboard profile assumption: `clipboardProfileDecision(policy,
    embedded, working)` — policies `ask` / `assume-working` /
    `convert` / `discard`; untagged clipboard pixels assume the
    working profile; a mismatched embedded profile under `ask`
    returns `needs-dialog` with the choices, never a silent convert.
  - Load-into-stack plan: ordering (as given / name), canvas size =
    largest source (or the open document), per-file centred rect,
    smart-object toggle, layer naming from file names.
  - Illustrator paste options: smart object / pixels / shape / path
    with what each preserves; SVG clipboard payloads route to the
    rasteriser for pixels, keep vector source for smart object.
  - Scanner/camera status: WIA/TWAIN have no web equivalent; the
    documented path is the Tauri shell / OS import folder, stated
    plainly with the drop/clipboard alternatives that do work.
- `src/server/image-import.ts` — server engine:
  - `placeIntoDocument(doc, { name, buffer, linked, sourceRef,
    transform, rasterise })` — decode (sharp; SVG via density so the
    rasterise dpi is real; PDF via `pdftoppm` argv when present, page /
    dpi / anti-alias / crop box honoured, plain error when poppler is
    absent), apply transform (resize + rotate), composite onto a
    canvas-sized transparent layer at the placed rect (overflow
    clipped), append as a smart-object layer: `smartSourcePngBase64`
    keeps the untransformed source, `placed` metadata records
    embedded/linked, source name/ref, source size, transform and
    rasterise options. Linked layers keep the source reference + a
    content hash so staleness is detectable.
  - `replacePlacedContents(doc, layerId, buffer)` — re-render a placed
    layer from new contents keeping its transform (Photoshop Replace
    Contents); refuses non-placed layers plainly.
  - `loadFilesIntoStack(files, options)` — new document sized to the
    largest source, one centred smart/raster layer per file.
  - `videoFramesToLayers(doc, buffer, { fps | count, start, end })` —
    ffmpeg argv extraction (temp dir, frame cap), frames appended as
    layers named by timestamp; plain error when ffmpeg is absent.
  - `importFromUrl(url)` — SSRF-guarded `fetchUpstream`, size cap,
    credentials in the URL refused, returns bytes + final name.
  - `pasteClipboard(doc, buffer, policy)` — profile decision applied;
    `needs-dialog` returns the decision without mutating.
  - `verifyImportWorkflows()` — deterministic fixture probes: drop
    classification, place fit/transform pixel evidence, replace
    contents, stack sizing/centring, SVG rasterise size, PDF rasterise
    (or stated poppler status), EPS status, clipboard profile matrix,
    URL credential refusal, video frames from a generated clip (or
    stated ffmpeg status), scanner status, Illustrator paste options.
- Layer model: `placed` metadata on `ImageLayer` (persisted in the
  document JSON like every other slice's state).
- Procedures (auto-MCP): `image.importCatalogue`,
  `image.verifyImport`, `image.importProbe`, `image.placeImage`,
  `image.replacePlacedContents`, `image.loadIntoStack`,
  `image.pasteClipboardImage`, `image.importImageFromUrl`,
  `image.videoFramesToLayers`.
- Panel: `ImportSection` — catalogue search, verify evidence, drop
  zone (files → place embedded/linked with scale), load-into-stack
  multi-file, paste from clipboard with profile policy, URL import,
  rasterise dpi/page/anti-alias controls, placed-layer list with
  replace-contents file picker.

## Honest scope

- EPS placement is status: no Ghostscript on the server; the plan
  states it and PDF/SVG rasterisation is real.
- Scanner/camera (WIA/TWAIN) is documented status via the Tauri shell;
  no device access is claimed from the web client.
- Linked smart objects record the source reference + hash and refresh
  via Replace Contents / re-place; watching a host file for changes
  needs host access wiring (stated, not faked).
- Explorer/Browser-panel drags deliver a path/URL payload to the same
  place pipeline; reading arbitrary host paths stays host-gated
  outside this slice.
