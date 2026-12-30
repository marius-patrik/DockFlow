import { embeddedSegments } from './embedded-segments';
import { isSensitiveQueryKey } from './is-sensitive-query-key';
import { MASK } from './video-privacy';

export function redactParams(params: URLSearchParams): URLSearchParams {
  const out = new URLSearchParams();
  for (const [key, value] of params.entries()) {
    if (isSensitiveQueryKey(key)) {
      out.append(key, MASK);
      continue;
    }
    // Mask credentials hidden in `;key=value` segments of a plain value.
    const redacted = embeddedSegments(value)
      .map((segment) =>
        segment.key !== null && isSensitiveQueryKey(segment.key)
          ? `${segment.key}=${MASK}`
          : segment.text,
      )
      .join(';');
    out.append(key, redacted);
  }
  return out;
}
