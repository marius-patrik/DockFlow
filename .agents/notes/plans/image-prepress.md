# Image slice 25 — Print & prepress verification (§40)

Contract for parity §40. No new dependencies, no profile special cases.
Compound boxes stay unchecked until every clause verifies. All colour
conversion, screening, trapping and PDF generation is server-side; the
client renders previews/reports and sends parameters.

## Shape

- `src/lib/image-prepress.ts` — pure catalogue + planners:
  - Prepress catalogue as data (print preview/proof, separations,
    overprint, trap, total ink limit, rich black, halftone screens,
    PDF/X + validation, spot plates, registration/crop marks), each
    with detail, honest status and backing procedure. Diacritics-folded
    search.
  - CMYK conversion with grey-component replacement + total-ink
    limiting, rich-black recipes (cool/warm/registration/rich) with
    total-ink readout, ink-coverage analysis (per-channel mean, max
    total, over-limit share) over CMYK pixel quads.
  - Overprint vs knockout compositing of ink quads (multiply inks on
    paper vs top ink knocking out below).
  - Trap planning: width in pt/mm/px at a resolution, choke/spread
    decision from relative luminance (lighter spreads into darker),
    neutral-density order.
  - Halftone screens: per-channel frequency (lpi), angle, dot shape
    (round/diamond/square/ellipse/line), classic CMYK angle set,
    grey levels from device dpi, moiré warning when two screen angles
    sit closer than 15°, rotated-grid threshold function per shape.
  - Marks geometry: crop + registration mark segments and colour-bar
    patches for a trim box with bleed, all outside the trim.
  - PDF/X validation rules as data + a pure validator over extracted
    PDF facts (version, GTS_PDFXVersion, output intent + embedded
    profile, trim/bleed boxes, marks present, spot plates named,
    effective resolution, fonts embedded / no live text, transparency
    flattened) returning pass/warn/fail per rule with plain detail.
  - Spot ink naming/sanitising (plate names survive PDF metadata).
- `src/server/image-prepress.ts` — server engine over real documents:
  - `prepressReport(doc, options)` — proof preview PNG (CMYK
    round-trip), separation plates (CMYK + spot plates from
    `Spot:`-named alpha channels and duotone inks), overprint preview
    PNG, ink coverage/limit stats, rich-black detection share.
  - `halftonePlate(doc, channel, screen)` — real screened plate PNG
    (rotated threshold grid at document resolution).
  - `trapPreview(doc, widthPt)` — edge trap: lighter colour spreads
    into darker neighbour by the trap width in px; returns preview
    PNG + trapped-pixel count.
  - `exportPdfX(doc, options)` — press PDF: image at trim size, bleed
    margin, crop + registration marks + CMYK colour bars + page info,
    TrimBox/BleedBox, output-intent dictionary (embedded ICC profile
    stream when the caller supplies one), GTS_PDFXVersion metadata,
    optional spot-plate pages. Returns bytes + validation report.
  - `validatePdfBytes(bytes)` — extracts facts from PDF bytes
    (boxes, intent, marks keywords, plate names, version) and runs
    the pure validator.
  - `verifyPrepress()` — deterministic fixture probes per catalogue
    case: proof vs separations agree, overprint darkens vs knockout,
    trap spreads light into dark, ink limit caps rich black, halftone
    coverage tracks tone + angles, PDF/X export validates + marks
    outside trim, spot plate coverage, rich-black recipe totals.
- Procedures (auto-MCP): `image.prepressCatalogue`,
  `image.verifyPrepress`, `image.prepressProbe`,
  `image.prepressReport`, `image.halftonePlate`,
  `image.trapPreview`, `image.exportPdfX`, `image.validatePdf`.
- Panel: `PrepressSection` — catalogue search, prepress report
  (proof/separation/overprint thumbnails + ink stats), halftone
  screen controls (channel/frequency/angle/shape) with plate preview,
  trap width + preview, PDF/X export download + validation readout,
  verify-all evidence.

## Honest scope

- CMYK separation is the documented device conversion (GCR + ink
  limit), not a binary-ICC press profile engine; a supplied ICC
  profile is embedded as the output intent, not used to reseparate.
- PDF/X output is PDF/X-style (boxes, output intent, marks, metadata,
  flattened raster, no live fonts); certification against the full
  PDF/X-4 spec needs an external validator — the built-in report
  checks the rules listed above and says so.
- Spot plates come from spot-named channels / duotone inks; arbitrary
  spot-colour artwork objects remain with the colour system.
- Trap is raster edge trapping at document resolution, not vector
  object trapping.
