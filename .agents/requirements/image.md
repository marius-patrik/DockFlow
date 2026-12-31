---
title: Image requirements
status: partial
updated: 2026-12-30
# req:image-0001
---

# Image <!-- req:image-0002 -->

Status: partial (PRD §5.14). The Photoshop-parity raster editor is <!-- req:image-0003 -->
live; checklist annotations in [photoshop.md](photoshop.md) record
slices through 38, beyond the master plan's slice-24 status.
Counted boxes at the last contract extraction: 4 checked / 744 open
compound boxes that flip only as every clause verifies, so slice
landing and box counts stay distinct. Open gaps include third-party
CMYK/gray/LUT profile conversion (authored profiles convert; unknown
profiles refuse by name), HEIC/PSB/EPS export depth and HEIC/JXL gain-map
authoring, Adobe-binary preset
formats, live co-editing (presence + lock today), and hosted/ONNX AI
model quality behind the existing API.

## Purpose <!-- req:image-0004 -->

The `image` panel edits raster artwork at Photoshop parity — layers, <!-- req:image-0005 -->
masks, retouch, colour, type, filters, Camera Raw, automation — with
a WebGPU tile renderer in the client and the document and all heavy
processing on the server.

## Behaviour and interfaces <!-- req:image-0006 -->

- One panel instance per open document (`image:<docId>` tab params); <!-- req:image-0007 -->
  raster file types (PSD/PSB/PNG/JPEG/WebP/TIFF/GIF/BMP/TGA/ICO/AVIF,
  Cineon/DPX/PCX/SGI/IFF, JPEG 2000 (JP2/JPX/J2K), camera RAW, SVG/EPS/PDF by
  rasterise-or-place choice) route here
  from Explorer, omnibar, drag-drop, and paste, with magic-byte
  sniffing winning over extension. New documents are created
  server-side immediately and gain a file association on Save As.
- External decoders (HEIC/JXL/JPEG 2000/EXR/RAW, server-side) <!-- req:image-0008 -->
  preserve depth into the decoded intermediate: JXL and JPEG 2000
  (JP2 container and raw J2K codestream, ffmpeg jpeg2000 decoder)
  force 16-bit PNG, EXR decodes
  to 32-bit float TIFF (values outside 0..1 preserved, source
  chromaticities converted to linear sRGB with Bradford white
  adaptation), HEIC gain-map auxiliary images compose to linear
  float TIFF from ISO 21496-1 `hdrgm` XMP, binary `tmap` item
  metadata, or Apple MakerNote/XMP headroom, RAW decodes to 16-bit
  TIFF, and forced depth is verified fail-closed. Float decodes
  land on the layer as a canvas-sized linear float master beside
  the 8-bit preview cache (document bitDepth 32; placed HDR sources
  resample in float, and TIFF export composites the masters), and
  each format's remaining losses are named in the decoder fidelity
  contract. EXR display window is the document canvas (data window
  cropped/padded onto it) and one channel layer reads consistently;
  float TIFF (32-bit or 16-bit half, gray/RGB/RGBA, chunky/planar,
  either byte order, BigTIFF 16-bit integer) opens and places at
  depth through every entry point, compressed float TIFF and
  non-finite samples refuse by name, and document bitDepth follows
  the deepest master placed into it.
- OpenEXR and Radiance HDR are built-in server codecs <!-- req:image-0009 -->
  (`image-exr.ts`, `image-radiance-hdr.ts`): EXR scanline read/write
  with half/float/uint arbitrary channels (sampling included),
  none/RLE/ZIPS/ZIP compression, associated alpha unpremultiplied
  into the straight-alpha master, and chromaticities converted to
  linear sRGB; tiled/deep/PIZ/B44/DWA EXR reads fall back to ffmpeg.
  Radiance RGBE read/write (RLE and flat, all orientations,
  PRIMARIES/EXPOSURE honoured, XYZE read) premultiplies alpha over
  black on export, as the format carries no alpha. Both open,
  import and place as 32-bit float-master documents and export from
  the float composite at any document depth, with EXR channel
  depth/compression/alpha and Radiance RLE configurable at export.
- Cineon, DPX, PCX, SGI and IFF ILBM open, import and place through <!-- req:image-0010 -->
  built-in server readers (`image-cineon.ts`, `image-dpx.ts`,
  `image-pcx-sgi-iff.ts`): Cineon grey/printing-density/Rec.709 at
  8/10/12/16-bit with pixel/line/channel interleave and tight/cell
  packing; DPX 1/8/10/12/16-bit integer and 16/32/64-bit float,
  packed/filled/RLE, RGB(A)/ABGR/BGR-family, grey and YCbCr
  descriptors, multi-element combine, density/log/linear/sRGB/
  BT.709/BT.2020/PQ/HLG transfer decoding and primaries conversion;
  PCX monochrome/16-colour/indexed/greyscale/RGB(A) raw+RLE; SGI
  verbatim/RLE grey/RGB(A) at 8/16-bit; IFF ILBM/PBM/ACBM indexed,
  ByteRun1, mask/transparent-colour, Extra Half-Brite, HAM6/HAM8
  and 24/32-plane direct colour. Printing-density codes linearise
  (black 95, white 685); >8-bit, density, linear and HDR-transfer
  sources land as a 16/32-bit float master beside the preview
  cache, plain 8-bit sources as 8-bit documents. ADX, ICtCp,
  composite/depth/user DPX descriptors, SGI colour-map modes and
  RGB8/RGBN/DEEP IFF forms refuse by name. All five write from the
  float composite (`image-legacy-write.ts`, export options in the
  formats section): Cineon printing-density RGB (premultiplied over
  black) or Rec.709 RGB(A) at 8/10/12/16-bit in 32-bit cells; DPX
  RGB(A) at 8/10/12/16-bit integer (filled method A at 10/12) or
  32-bit float with density/sRGB/BT.709/linear transfer; PCX 8-bit
  RGB(A) planes, SGI RGB(A) at 8/16-bit (16-bit for 16/32-bit
  documents) and IFF 24/32-plane direct-colour ILBM, each with
  compression (RLE/ByteRun1) and alpha configurable.
- JPEG 2000 writes from the float composite (`image-jpeg2000.ts`, <!-- req:image-0011 -->
  export options in the formats section) through the provisioned
  ffmpeg/libopenjpeg encoder — no new dependency, and a missing
  tool or encoder refuses by name. ffmpeg encodes the codestream
  components and Dockflow authors the container boxes itself
  (`image-jpeg2000-boxes.ts`): JP2 or JPX container (brand, image
  header, colour specification, channel definitions, capture
  resolution in dpi) or raw J2K codestream, at 8/16-bit (16-bit
  for 16/32-bit documents), reversible lossless by default or
  irreversible lossy at a configurable compression ratio, alpha
  configurable (premultiplied over black without it; CMYK carries
  no alpha), wavelet resolution levels derived from the image
  size. Colour authoring declares sRGB, sYCC or CMYK enumerated
  (CMYK grey-component replacement and ink limit configurable) or
  embeds the authored binary ICC profile in a restricted-ICC
  `colr` box for sRGB/Adobe RGB/ProPhoto/Display P3 with pixels
  converted into that space. JP2/JPX/J2K open to the 16-bit
  master, with CMYK, sYCC and authored-ICC RGB converting through
  Dockflow colour maths from the exact codestream samples; JPM
  compound containers and JPX compositing layers refuse by name,
  and >16-bit samples remain.
- ICC profiles embed/extract/honour across JPEG APP2, PNG iCCP, <!-- req:image-0012 -->
  PSD/PSB image resource 1039, TIFF tag 34675 (classic + BigTIFF,
  first IFD rebuilt at EOF so strip offsets stay valid), WebP ICCP
  (VP8X synthesised for simple VP8/VP8L files), AVIF/HEIC
  `colr`/`prof` (ipma-associated to the primary item, iloc extents
  shifted past the resized meta box) and JPEG XL codestream
  metadata (ffmpeg/libjxl; embed/strip on existing stills
  re-encode losslessly from the decoded pixels, animated/partial
  codestreams refuse by name), joining JPEG 2000 restricted-ICC:
  export embeds the authored binary profile for the document space
  by default (configurable off, or a chosen space with pixels
  converted first; 16/32-bit space conversion at export refuses by
  name; JPEG XL writes lossless by default with quality/distance
  and alpha configurable, HEIC encoding refuses by name — no HEVC
  encoder in the provisioned libheif, no HEIF muxer in ffmpeg),
  formats with no ICC carrier refuse by name when embedding is
  requested, existing files embed/strip from the colour panel, and
  open, place, replace contents and load-into-stack extract the
  embedded profile and apply use-embedded (recognised space
  declared, name preserved on the document; placed pixels convert
  into the document space) / convert to working / assign working /
  discard under the per-mode colour policy (RGB/CMYK/gray
  preserve/convert/off/ask, ask-on-mismatch and ask-on-missing
  toggles, remembered per-profile exceptions, persisted per
  account in `_colour-policy.json`), with the dialog remembering
  the choice per profile name and conversion from an unrecognised
  profile or with float masters refusing by name. Dockflow also
  authors CMYK output profiles (coated/uncoated/newsprint/custom
  ink, `prtr`, Lab PCS), gray profiles (gamma 2.2 / dot gain 20%,
  `mntr`, XYZ PCS, kTRC) with A2B/B2A LUTs — lut16 `mft2` by
  default, `mAB`/`mBA` configurable, as are header intent/platform,
  dot gain, ink limit, GCR, gamma and CLUT grid — and a custom RGB
  matrix profile (`mntr`, XYZ PCS) with configurable primaries xy,
  white point xy and gamma (degenerate geometry refuses by name;
  it embeds and converts on open through its own rXYZ/gXYZ/bXYZ/TRC
  tags and is not a document working space). CMYK builds accept
  solid ink colours, GCR/UCR separation with UCR strength,
  black-generation curve, UCA, total ink limit and a spot ink
  colour with its own spot dot gain on the K plate (no separate
  fifth spot channel), all baked into the LUTs; the generic ink
  model is stated in `image-colour/profiles.ts` and cross-checked
  against lcms. Recognised authored CMYK/gray profiles embed into existing files
  from the colour panel, declare CMYK/grayscale mode when used
  embedded, and convert to the working space through their LUT
  (gray exact; the CMYK separation is recovered from the RGB
  backing store, so conversion is exact for the rendering and
  approximate for the original K separation); LUT parsing covers
  mft1/mft2/mAB/mBA with curv/para curves. Exporting RGB pixels
  with a CMYK/gray profile refuses by name rather than
  misdeclaring the values, and third-party profiles stay
  preserved-by-name with conversion refused by name.
- 16-bit and 32-bit documents share one linear float layer master <!-- req:image-0013 -->
  (`image-depth.ts`): 16-bit decodes (JXL/RAW, 16-bit PNG/TIFF open
  and place) land at full uint16 precision with document bitDepth 16,
  HDR float at 32, each beside the clamped 8-bit preview cache.
  Pixel tools (brush, fill, gradient, adjust, mask apply, geometry,
  transform, merge, eyedropper) edit the master in encoded float
  space and regenerate the preview; destructive filters (classic and
  gallery), retouch, content-aware fill and patch run the same
  kernels on the encoded float pixels unclamped, so blurred, cloned
  or sharpened HDR highlights keep their exact values and untouched
  pixels stay exact. Smart-filter stacks render through the same
  float path at composite time — float export, merge/stamp and
  rasterise bake the stack exact-float, and the preview composite
  clamps the float-filtered master rather than filtering the clamped
  preview cache; disabled entries and per-filter opacity blend in
  encoded float space. The float compositor carries the full stack
  semantics of the preview composite — blend modes (encoded-float
  formulas, unclamped, so linear dodge adds past white and multiply
  scales a highlight; HSL modes clamp into the display cube),
  masks, clipping, layer styles in the same paint order, fill
  opacity, adjustment layers (encoded-float, unclamped) and fill
  layers — with alpha compositing in linear light, so an in-range
  stack exports what the preview shows and HDR values survive every
  layer kind. TIFF export is float at 32-bit and 16-bit
  integer at 16-bit, PNG export is 16-bit at either depth, and
  bit-depth conversion clamps/drops/gains masters per layer.
  Shadows/Highlights tone masks and HDR Toning local adaptation
  read radius-blurred luminance (separable box blur, edge-clamped)
  in both the preview and float compositors; HDR Toning carries
  exposure & gamma, highlight compression, equalize histogram,
  local adaptation (base/detail, strength/detail/shadow/highlight/
  vibrance/saturation) and a toning curve that extrapolates past
  white on float masters. Save Defaults persists per-account
  Shadows/Highlights and HDR Toning parameters
  (`_adjustment-defaults.json`, normalised over the built-ins,
  panel Save-as-defaults/reset) seeding every new adjustment layer
  of that type. Merge to HDR Pro toning carries exposure, gamma,
  detail, shadow/highlight, vibrance/saturation and a luminance
  toning curve (extrapolating, panel presets plus arbitrary points
  over the API) over the aligned, deghosted radiance merge; the
  complete-toning-in-Camera-Raw option lands the merge as a
  non-destructive Camera Raw layer developing from the float
  radiance master in shoulder space (exposure/tone/curves recover
  highlights above white, colour/detail stages shared with the
  ordinary develop path), seeded from the merge toning controls
  with gamma folded into the point curve.
- Layers with masks, adjustment/fill layers, clipping, blend modes and <!-- req:image-0014 -->
  layer styles; brush and retouch tools; selections; destructive and
  smart filters; colour modes and proofing; type/shapes/paths; Camera
  Raw; HDR/photomerge; AI segmentation and generative tools; history
  states and snapshots; a video timeline; actions/batch and sandboxed
  scripting; workspaces and a panel catalogue; collaboration with
  role-enforced shared editing and share-for-review links; print and
  prepress; metadata and ICC colour management; broad format support
  including PSD.
- Canvas, tool strip, and dockable side panels are panel content; <!-- req:image-0015 -->
  tools, options-bar content, and status (zoom, size, colour mode,
  profile, save state, job progress) register through the global
  toolbar, focused-target actions, context menus, omnibar, and
  rebindable `image.*` keybindings. EN/CS/SK throughout.

## API, data and persistence <!-- req:image-0016 -->

- tRPC `image.*` (`packages/server/src/image.ts` and slice modules) covers <!-- req:image-0017 -->
  document CRUD, layer/tool/filter/colour/raw/AI/automation/
  collaboration operations, presets, workspaces, and verification
  matrices; every procedure is an MCP tool automatically (ADR-0028).
- Documents are server-side and file-backed per account under <!-- req:image-0018 -->
  `data/image-docs/<userId>/` (document JSON plus history), with
  collaboration state under `data/image-collab/<documentId>.json`;
  tool options, presets, and workspace state persist per account
  beside the documents with a localStorage mirror. Moving these
  stores into Postgres is remaining work under the data-everywhere
  rule; the API contract is unchanged by that move.

## Configuration <!-- req:image-0019 -->

A full preferences model (15 categories: general, interface, <!-- req:image-0020 -->
workspace, tools, history/cache, file handling, performance, cursors,
transparency/gamut, units/rulers, guides/grid/slices, plug-ins, type,
3D, technology previews) with defaults, clamping, diff-from-defaults,
and per-category reset, plus seven built-in workspaces, custom
workspaces, menu customisation, and shortcut sets. The shell profile
and theme layers remain the outer customisation layer; a dedicated
`image` section in `settings.yaml` is remaining wiring.

## Invariants and security <!-- req:image-0021 -->

- Processing is server-side (ADR-0017): compositing, filters, raw <!-- req:image-0022 -->
  development, AI engines, and export run on the server; the client
  renders tiles and sends operations. Deterministic engines are
  seeded, so the same operation on the same document reproduces.
- Shared documents enforce roles on every procedure (viewer read, <!-- req:image-0023 -->
  commenter comment, editor edit, owner share/delete); share-for-
  review links store only a SHA-256 hash of a one-time-shown token,
  expire, and bind redemption to a signed-in account.
- Scripting runs in a sandbox with no host objects; plugins are <!-- req:image-0024 -->
  declarative manifests. Format support states read/write/status
  honestly per format in the registry.

## Verification <!-- req:image-0025 -->

`.dev/scripts/image-smoke.ts` runs the end-to-end flows (including the <!-- req:image-0026 -->
multi-account collaboration flow), unit tests cover the slice
engines, and verification matrices check blend modes, adjustments,
filters, tools, and export formats against reference cases.
`bun run verify` gates the whole change; compound parity boxes flip
only when every clause verifies (ADR-0022).

## Links <!-- req:image-0027 -->

- Product: [PRD §5.14](../PRD.md); requirements: <!-- req:image-0028 -->
  [requirements/photoshop.md](photoshop.md)
- Decisions: [ADR-0017 server processing](../decisions/0017-server-processing-client-frontend.md), <!-- req:image-0029 -->
  [ADR-0022 parity checklists](../decisions/0022-parity-checklists.md),
  [ADR-0028 API as MCP](../decisions/0028-entire-app-api-as-mcp.md)
- Plan: [photoshop-editor](../plans/photoshop-editor.md) (future <!-- req:image-0032 -->
  remainder and sequencing; the implemented contract is in
  [photoshop.md](photoshop.md))
- Module requirements: [image-detail-verification](image-detail-verification.md), <!-- req:image-0030 -->
  [image-filter-verification](image-filter-verification.md),
  [image-raw-verification](image-raw-verification.md)
- Sibling contracts: [shell.md](shell.md), [illustrator.md](illustrator.md) <!-- req:image-0031 -->
