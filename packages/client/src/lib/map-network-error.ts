import type { NetworkErrorInfo } from './video-network';

/** Map a fetch/ffmpeg failure to a human message with a next action. */
export function mapNetworkError(raw: string): NetworkErrorInfo {
  const text = raw.toLowerCase();
  if (/401|403|unauthorized|forbidden|authentication/.test(text))
    return {
      message:
        'The stream refused access — it likely needs credentials or a referrer/cookie header.',
      retryable: false,
      action: 'check-credentials',
    };
  if (/404|not found/.test(text))
    return {
      message: 'The stream URL was not found (404). Check the URL is current.',
      retryable: false,
      action: 'edit-url',
    };
  if (/timed? ?out|etimedout|deadline/.test(text))
    return {
      message: 'The stream server did not answer in time.',
      retryable: true,
      action: 'retry',
    };
  if (/econnrefused|connection refused/.test(text))
    return {
      message: 'Connection refused — the host is reachable but nothing is streaming on that port.',
      retryable: true,
      action: 'retry',
    };
  if (/enotfound|getaddrinfo|name or service/.test(text))
    return {
      message: 'The stream host name could not be resolved.',
      retryable: false,
      action: 'edit-url',
    };
  if (/certificate|tls|ssl/.test(text))
    return {
      message: 'TLS verification failed for the stream host.',
      retryable: false,
      action: 'edit-url',
    };
  if (/invalid data|moov atom|unsupported codec|decoder/.test(text))
    return {
      message: 'The stream answered but its media format could not be decoded.',
      retryable: false,
      action: 'none',
    };
  return {
    message: `Stream failed: ${raw.slice(0, 200)}`,
    retryable: true,
    action: 'retry',
  };
}
