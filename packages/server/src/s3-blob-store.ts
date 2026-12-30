import { createHash, createHmac } from 'node:crypto';
import {
  type BlobHead,
  type BlobPresignedGet,
  type BlobPutResult,
  type BlobStore,
  blobStorageKey,
  isSha256,
  LocalBlobStore,
  sha256Hex,
} from './blob-store';

/**
 * S3-compatible BlobStore (database.md §9): private bucket on
 * S3/R2/MinIO behind the same content-addressed interface as the
 * local filesystem store, so export objects past the in-band caps
 * transfer directly from the bucket via short-lived presigned GET
 * URLs instead of through the API. SigV4 is implemented with
 * node:crypto — no AWS SDK dependency. Credentials are server
 * configuration (`.env` only, never logged, never returned):
 *
 *   DOCKFLOW_S3_ENDPOINT          https://s3.<region>.amazonaws.com,
 *                                 https://<account>.r2.cloudflarestorage.com,
 *                                 http://localhost:9000 (MinIO), …
 *   DOCKFLOW_S3_BUCKET            private bucket name
 *   DOCKFLOW_S3_REGION            default us-east-1 (R2: auto)
 *   DOCKFLOW_S3_ACCESS_KEY_ID / DOCKFLOW_S3_SECRET_ACCESS_KEY
 *   DOCKFLOW_S3_SESSION_TOKEN     optional (temporary credentials)
 *   DOCKFLOW_S3_KEY_PREFIX        optional key prefix, e.g. dockflow/
 *   DOCKFLOW_S3_FORCE_PATH_STYLE  1/0; default path-style off AWS,
 *                                 virtual-hosted on amazonaws.com
 *   DOCKFLOW_S3_PRESIGN_EXPIRY_SECONDS  default 900, clamped 60..604800
 *
 * No S3 variables at all = local filesystem store (the embedded/dev
 * default, unchanged). A partial set refuses to resolve — naming the
 * missing variables, never their values — so a half-configured host
 * fails loudly instead of silently writing blobs to local disk while
 * presigning URLs into an empty bucket. Object keys are the same
 * fan-out storage keys the catalogue records (`aa/bb/<sha256>`),
 * under the optional prefix; `get` re-verifies the digest like the
 * local store, so corruption surfaces instead of serving wrong bytes.
 */

export interface S3BlobConfig {
  endpoint: string;
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken: string | null;
  keyPrefix: string;
  forcePathStyle: boolean;
  presignExpirySeconds: number;
}

const REQUIRED = [
  'DOCKFLOW_S3_ENDPOINT',
  'DOCKFLOW_S3_BUCKET',
  'DOCKFLOW_S3_ACCESS_KEY_ID',
  'DOCKFLOW_S3_SECRET_ACCESS_KEY',
] as const;

function present(env: NodeJS.ProcessEnv, name: string): string | null {
  const raw = env[name]?.trim();
  return raw ? raw : null;
}

export function resolveS3BlobConfig(env: NodeJS.ProcessEnv = process.env): S3BlobConfig | null {
  const values = REQUIRED.map((name) => present(env, name));
  if (values.every((value) => value === null)) return null;
  const missing = REQUIRED.filter((_, index) => values[index] === null);
  if (missing.length > 0) {
    throw new Error(`S3 blob store partially configured; missing ${missing.join(', ')}`);
  }
  const [endpointRaw, bucket, accessKeyId, secretAccessKey] = values as [
    string,
    string,
    string,
    string,
  ];
  let endpoint: URL;
  try {
    endpoint = new URL(endpointRaw);
  } catch {
    throw new Error('DOCKFLOW_S3_ENDPOINT is not a valid URL');
  }
  if (endpoint.protocol !== 'https:' && endpoint.protocol !== 'http:') {
    throw new Error('DOCKFLOW_S3_ENDPOINT must be http(s)');
  }
  if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket)) {
    throw new Error('DOCKFLOW_S3_BUCKET is not a valid bucket name');
  }
  const prefixRaw = present(env, 'DOCKFLOW_S3_KEY_PREFIX') ?? '';
  const keyPrefix = prefixRaw.replace(/^\/+/, '');
  if (keyPrefix.split('/').includes('..')) {
    throw new Error('DOCKFLOW_S3_KEY_PREFIX must not contain .. segments');
  }
  const pathStyleRaw = present(env, 'DOCKFLOW_S3_FORCE_PATH_STYLE');
  const forcePathStyle =
    pathStyleRaw === null
      ? !endpoint.hostname.endsWith('.amazonaws.com')
      : pathStyleRaw === '1' || pathStyleRaw.toLowerCase() === 'true';
  const expiryRaw = Number(present(env, 'DOCKFLOW_S3_PRESIGN_EXPIRY_SECONDS') ?? '900');
  const presignExpirySeconds = Number.isSafeInteger(expiryRaw)
    ? Math.min(604800, Math.max(60, expiryRaw))
    : 900;
  return {
    endpoint: endpoint.toString().replace(/\/$/, ''),
    bucket,
    region: present(env, 'DOCKFLOW_S3_REGION') ?? 'us-east-1',
    accessKeyId,
    secretAccessKey,
    sessionToken: present(env, 'DOCKFLOW_S3_SESSION_TOKEN'),
    keyPrefix: keyPrefix && !keyPrefix.endsWith('/') ? `${keyPrefix}/` : keyPrefix,
    forcePathStyle,
    presignExpirySeconds,
  };
}

/** The configured blob store: S3-compatible when configured, else local. */
export function resolveBlobStore(env: NodeJS.ProcessEnv = process.env): BlobStore {
  const config = resolveS3BlobConfig(env);
  return config ? new S3BlobStore(config) : new LocalBlobStore();
}

function uriEncode(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function encodeKey(key: string): string {
  return key.split('/').map(uriEncode).join('/');
}

function hmac(key: Buffer | string, data: string): Buffer {
  return createHmac('sha256', key).update(data).digest();
}

function amzDate(now: Date): { date: string; stamp: string } {
  const stamp = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  return { date: stamp.slice(0, 8), stamp };
}

const EMPTY_SHA256 = sha256Hex(new Uint8Array());

export class S3BlobStore implements BlobStore {
  readonly #config: S3BlobConfig;
  readonly #fetch: typeof fetch;
  readonly #now: () => Date;

  constructor(config: S3BlobConfig, options: { fetchFn?: typeof fetch; now?: () => Date } = {}) {
    this.#config = config;
    this.#fetch = options.fetchFn ?? fetch;
    this.#now = options.now ?? (() => new Date());
  }

  #objectUrl(storageKey: string): URL {
    const endpoint = new URL(this.#config.endpoint);
    const key = `${this.#config.keyPrefix}${storageKey}`;
    if (this.#config.forcePathStyle) {
      endpoint.pathname = `/${this.#config.bucket}/${encodeKey(key)}`;
    } else {
      endpoint.hostname = `${this.#config.bucket}.${endpoint.hostname}`;
      endpoint.pathname = `/${encodeKey(key)}`;
    }
    return endpoint;
  }

  #signingKey(date: string): Buffer {
    const kDate = hmac(`AWS4${this.#config.secretAccessKey}`, date);
    const kRegion = hmac(kDate, this.#config.region);
    const kService = hmac(kRegion, 's3');
    return hmac(kService, 'aws4_request');
  }

  #scope(date: string): string {
    return `${date}/${this.#config.region}/s3/aws4_request`;
  }

  /** Header-signed request (put/get/head/delete against the bucket). */
  async #request(
    method: string,
    storageKey: string,
    body: Uint8Array | Blob | null,
    payloadSha256: string,
  ): Promise<Response> {
    const url = this.#objectUrl(storageKey);
    const { date, stamp } = amzDate(this.#now());
    const headers: Record<string, string> = {
      host: url.host,
      'x-amz-content-sha256': payloadSha256,
      'x-amz-date': stamp,
    };
    if (this.#config.sessionToken) headers['x-amz-security-token'] = this.#config.sessionToken;
    const signedNames = Object.keys(headers).sort();
    const canonicalHeaders = signedNames.map((name) => `${name}:${headers[name]}\n`).join('');
    const canonicalRequest = [
      method,
      url.pathname,
      '',
      canonicalHeaders,
      signedNames.join(';'),
      payloadSha256,
    ].join('\n');
    const stringToSign = [
      'AWS4-HMAC-SHA256',
      stamp,
      this.#scope(date),
      sha256Hex(new TextEncoder().encode(canonicalRequest)),
    ].join('\n');
    const signature = createHmac('sha256', this.#signingKey(date))
      .update(stringToSign)
      .digest('hex');
    const { host: _host, ...sendHeaders } = headers;
    return this.#fetch(url, {
      method,
      headers: {
        ...sendHeaders,
        authorization:
          `AWS4-HMAC-SHA256 Credential=${this.#config.accessKeyId}/${this.#scope(date)}, ` +
          `SignedHeaders=${signedNames.join(';')}, Signature=${signature}`,
      },
      body: body as BodyInit | null,
    });
  }

  async #expectOk(response: Response, action: string, sha256: string): Promise<void> {
    if (response.ok) return;
    throw new Error(`S3 blob ${action} ${sha256} failed: HTTP ${response.status}`);
  }

  async put(bytes: Uint8Array): Promise<BlobPutResult> {
    const sha256 = sha256Hex(bytes);
    const storageKey = blobStorageKey(sha256);
    const existing = await this.head(sha256);
    if (existing) {
      if (existing.sizeBytes !== bytes.byteLength) {
        throw new Error(
          `blob ${sha256} exists with size ${existing.sizeBytes}, refusing overwrite with ${bytes.byteLength}`,
        );
      }
      return { sha256, sizeBytes: bytes.byteLength, storageKey, deduped: true };
    }
    await this.#expectOk(await this.#request('PUT', storageKey, bytes, sha256), 'put', sha256);
    return { sha256, sizeBytes: bytes.byteLength, storageKey, deduped: false };
  }

  async putFile(sourcePath: string): Promise<BlobPutResult> {
    const hash = createHash('sha256');
    let sizeBytes = 0;
    for await (const chunk of Bun.file(sourcePath).stream()) {
      hash.update(chunk);
      sizeBytes += chunk.byteLength;
    }
    const sha256 = hash.digest('hex');
    const storageKey = blobStorageKey(sha256);
    const existing = await this.head(sha256);
    if (existing) {
      if (existing.sizeBytes !== sizeBytes) {
        throw new Error(
          `blob ${sha256} exists with size ${existing.sizeBytes}, refusing overwrite with ${sizeBytes}`,
        );
      }
      return { sha256, sizeBytes, storageKey, deduped: true };
    }
    const file = Bun.file(sourcePath);
    await this.#expectOk(await this.#request('PUT', storageKey, file, sha256), 'put', sha256);
    return { sha256, sizeBytes, storageKey, deduped: false };
  }

  async get(sha256: string): Promise<Uint8Array> {
    const storageKey = blobStorageKey(sha256);
    const response = await this.#request('GET', storageKey, null, EMPTY_SHA256);
    await this.#expectOk(response, 'get', sha256);
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (sha256Hex(bytes) !== sha256) {
      throw new Error(`blob ${sha256} digest mismatch on read (corrupt object)`);
    }
    return bytes;
  }

  async head(sha256: string): Promise<BlobHead | null> {
    const storageKey = blobStorageKey(sha256);
    const response = await this.#request('HEAD', storageKey, null, EMPTY_SHA256);
    if (response.status === 404) return null;
    await this.#expectOk(response, 'head', sha256);
    const sizeBytes = Number(response.headers.get('content-length') ?? '0');
    return { sha256, sizeBytes, storageKey };
  }

  async delete(sha256: string): Promise<boolean> {
    const storageKey = blobStorageKey(sha256);
    const existing = await this.head(sha256);
    if (!existing) return false;
    const response = await this.#request('DELETE', storageKey, null, EMPTY_SHA256);
    await this.#expectOk(response, 'delete', sha256);
    return true;
  }

  /**
   * Query-signed GET URL (SigV4 presign): the browser/client
   * transfers directly from the private bucket until expiry.
   * UNSIGNED-PAYLOAD per the presign spec; only `host` is signed so
   * the URL works from any client.
   */
  async presignGet(sha256: string): Promise<BlobPresignedGet> {
    if (!isSha256(sha256)) throw new Error(`invalid blob sha256: ${sha256}`);
    const url = this.#objectUrl(blobStorageKey(sha256));
    const now = this.#now();
    const { date, stamp } = amzDate(now);
    const expires = this.#config.presignExpirySeconds;
    const query: Record<string, string> = {
      'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
      'X-Amz-Credential': `${this.#config.accessKeyId}/${this.#scope(date)}`,
      'X-Amz-Date': stamp,
      'X-Amz-Expires': String(expires),
      'X-Amz-SignedHeaders': 'host',
    };
    if (this.#config.sessionToken) query['X-Amz-Security-Token'] = this.#config.sessionToken;
    const canonicalQuery = Object.keys(query)
      .sort()
      .map((name) => `${uriEncode(name)}=${uriEncode(query[name] ?? '')}`)
      .join('&');
    const canonicalRequest = [
      'GET',
      url.pathname,
      canonicalQuery,
      `host:${url.host}\n`,
      'host',
      'UNSIGNED-PAYLOAD',
    ].join('\n');
    const stringToSign = [
      'AWS4-HMAC-SHA256',
      stamp,
      this.#scope(date),
      sha256Hex(new TextEncoder().encode(canonicalRequest)),
    ].join('\n');
    const signature = createHmac('sha256', this.#signingKey(date))
      .update(stringToSign)
      .digest('hex');
    url.search = `${canonicalQuery}&X-Amz-Signature=${signature}`;
    return {
      url: url.toString(),
      expiresAt: new Date(now.getTime() + expires * 1000).toISOString(),
    };
  }
}
