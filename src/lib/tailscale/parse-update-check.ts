/**
 * Parse Tailscale client update-check output (`tailscale update
 * --dry-run` and/or `tailscale version`). Formats vary by platform and
 * release, so this is phrase/version tolerant and never guesses:
 * unknown output yields nulls, not a fabricated "up to date".
 */
export interface TailscaleUpdateCheck {
  currentVersion: string | null;
  latestVersion: string | null;
  /** true = newer available, false = already latest, null = unknown. */
  updateAvailable: boolean | null;
}

const VERSION = /(\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?)/;

function versionAfter(text: string, label: RegExp): string | null {
  const match = text.match(label);
  return match?.[1] ?? null;
}

export function parseTailscaleUpdateCheck(text: string): TailscaleUpdateCheck {
  const lower = text.toLowerCase();
  const arrow = text.match(
    /(\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?)\s*(?:->|→|to)\s*(\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?)/,
  );
  const currentVersion =
    arrow?.[1] ??
    versionAfter(
      text,
      new RegExp(`(?:current(?: version)?|running|installed)[^0-9]*${VERSION.source}`, 'i'),
    ) ??
    // `tailscale version` prints the bare version on its first line.
    text.trim().match(new RegExp(`^${VERSION.source}\\b`))?.[1] ??
    null;
  const latestVersion =
    arrow?.[2] ??
    versionAfter(
      text,
      new RegExp(`(?:latest(?: version)?|available(?: version)?)[^0-9]*${VERSION.source}`, 'i'),
    ) ??
    null;

  let updateAvailable: boolean | null = null;
  if (/already (?:running )?(?:the )?latest|up[- ]to[- ]date|no update available/.test(lower)) {
    updateAvailable = false;
  } else if (/update available|new version available|upgrade available/.test(lower)) {
    updateAvailable = true;
  } else if (currentVersion && latestVersion) {
    updateAvailable = currentVersion !== latestVersion;
  }
  return { currentVersion, latestVersion, updateAvailable };
}
