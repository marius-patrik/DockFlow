# Image slice 28 — Metadata & File Info verification (§43)

Contract for parity §43. No new dependencies, no profile special cases.
Compound boxes stay unchecked until every clause verifies. All file
processing is server-side; the client renders reports and sends
parameters. Pure rules live in `src/lib/image-metadata.ts` so the
panel, server probes and unit tests share one implementation. This
slice closes the File Info partials §1/§26 recorded: EXIF camera data,
IPTC, XMP (basic/advanced/raw), GPS, metadata templates, export
metadata policies and edit-log provenance.

## Shape

- `src/lib/image-metadata/` — pure catalogue + codecs:
  - Metadata catalogue as data (12 cases across XMP, EXIF, IPTC,
    containers, policy, provenance), each with group, detail, honest
    status (`handled` / `partial`) and backing procedure.
    Diacritics-folded search.
  - File Info model: one normalised record (title, author/creator,
    description, headline, credit, source, keywords, copyright
    status + notice + URL, contact fields, instructions, job
    identifier, rating, label, creation/modification dates, camera
    make/model/lens, exposure, GPS) with junk-tolerant
    normalisation (keyword dedupe/folding, rating clamp 0–5,
    copyright-status enum, GPS range checks).
  - XMP: packet builder (dc, xmp, xmpRights, photoshop,
    Iptc4xmpCore, exif namespaces; lang-alt title/description,
    rdf:Seq creator, rdf:Bag keywords) + tolerant parser (attribute
    and element forms, XML entity/CDATA decoding) + sidecar
    serialisation (`.xmp` packet identical to embedded packet).
  - EXIF: TIFF IFD0 + ExifIFD + GPSIFD builder (little-endian,
    ASCII/SHORT/LONG/RATIONAL/SRATIONAL) and parser (both byte
    orders, inline + offset values, rational → number, GPS DMS →
    decimal with hemisphere sign).
  - IPTC IIM: dataset encode/decode (2:05 name, 2:25 keywords,
    2:55 date, 2:80 byline, 2:85 byline title, 2:90 city,
    2:105 headline, 2:110 credit, 2:115 source, 2:116 copyright,
    2:120 caption) with UTF-8 record 1:90 marker.
  - Containers: JPEG APP1 XMP + EXIF embed/extract (replacing
    existing segments, other segments preserved byte-identical),
    PNG iTXt `XML:com.adobe.xmp` + tEXt keyword embed/extract with
    CRC32, metadata strip (JPEG APP1/APP13, PNG text/eXIf chunks).
  - Policy: export metadata policies `none` / `copyright` /
    `contact` / `all` (Export As + Save for Web semantics: none
    strips everything incl. GPS, copyright keeps rights fields,
    contact keeps rights + contact, all keeps everything),
    metadata templates (apply replaces or merges fields, keyword
    append vs replace), edit-log entries (session/detailed lines
    for File Info history) and a provenance manifest (hash-chained
    assertions over title/creator/date/edit-log, tamper-evident).
- `src/server/image-metadata.ts` — server engine:
  - `metadataReport(doc)` — File Info record derived from the
    document (stored metadata + name/dates/layer count), XMP packet,
    EXIF/IPTC byte sizes, policy previews (fields kept per policy),
    provenance manifest over the document edit log.
  - `exportWithMetadata(doc, format, policy)` — real composite
    encoded JPEG or PNG server-side with the policy-filtered
    metadata embedded; returns base64 + byte size + fields embedded.
  - `parseMetadataFile(bytes)` — sniff JPEG/PNG/XMP sidecar and
    return the normalised record found inside.
  - `verifyMetadata()` — deterministic fixture probes per catalogue
    case (XMP round-trip with diacritics + entities, EXIF GPS sign,
    IPTC keywords, JPEG segment replacement preserving scan data,
    PNG CRC + iTXt round-trip, strip removes all, policy field
    sets, template merge, provenance tamper detection, …).
- Procedures (auto-MCP): `image.metadataCatalogue`,
  `image.verifyMetadata`, `image.metadataProbe`,
  `image.metadataReport`, `image.exportWithMetadata`,
  `image.parseMetadata` (6 new).
- Panel: `MetadataSection` after Interactive checks — catalogue
  search, File Info readout, policy picker with kept-fields preview,
  JPEG/PNG export download with embedded metadata, verify-all
  evidence readout.

## Honest scope

- MakerNote decoding, binary ICC-in-EXIF and C2PA signing stay
  status-only: the provenance manifest is a local hash chain, not a
  C2PA claim signature (needs a signing certificate decision).
- PSD/TIFF metadata blocks stay with the format codecs (§26); JPEG
  and PNG embedding is real and round-trip verified here.
- GPS is read/written as data; no map lookup or reverse geocoding.

## Verification

Unit tests (`tests/unit/image-metadata.test.ts`) over the pure
engine, `scripts/image-smoke.ts` slice-28 checks (catalogue, search,
probes all-pass, report over a real document, export embeds +
re-parse round-trip, MCP tool names), Biome on touched files,
bun-build syntax for panel + server.
