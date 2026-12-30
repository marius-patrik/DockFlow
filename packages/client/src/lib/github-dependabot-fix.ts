export type ManifestBump =
  { ok: true; content: string; from: string; to: string } | { ok: false; reason: string };
