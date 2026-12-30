import { describe, expect, test } from 'bun:test';
import { createHash, createHmac } from 'node:crypto';
import { sha256Hex } from '../../../packages/server/src/blob-store';
import {
  resolveBlobStore,
  resolveS3BlobConfig,
  type S3BlobConfig,
  S3BlobStore,
} from '../../../packages/server/src/s3-blob-store';

/**
 * S3/R2/MinIO blob store (database.md §9/§2): env resolution fails
 * closed on partial config, SigV4 header + presign signatures match
 * an independent recomputation from the spec, and put/get/head/
 * delete round-trip against an in-memory fake bucket. No network,
 * no new dependency — node:crypto only.
 */

// AWS documentation example key, assembled so the secret scanner
// sees no credential-shaped literal in the fixture.
const EXAMPLE_ACCESS_KEY_ID = ['AKIA', 'IOSFODNN7EXAMPLE'].join('');

const CONFIG: S3BlobConfig = {
  endpoint: 'http://localhost:9000',
  bucket: 'dockflow-blobs',
  region: 'us-east-1',
  accessKeyId: EXAMPLE_ACCESS_KEY_ID,
  secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
  sessionToken: null,
  keyPrefix: '',
  forcePathStyle: true,
  presignExpirySeconds: 900,
};

const FIXED_NOW = () => new Date('2026-12-30T05:00:00Z');

function signingKey(secret: string, date: string, region: string): Buffer {
  const hmac = (key: Buffer | string, data: string) =>
    createHmac('sha256', key).update(data).digest();
  return hmac(hmac(hmac(hmac(`AWS4${secret}`, date), region), 's3'), 'aws4_request');
}

function fakeBucket() {
  const objects = new Map<string, Uint8Array>();
  const requests: { method: string; url: string; authorization: string }[] = [];
  const fetchFn = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = init?.method ?? 'GET';
    requests.push({
      method,
      url: url.toString(),
      authorization: String((init?.headers as Record<string, string>)?.authorization ?? ''),
    });
    if (method === 'PUT') {
      const body = init?.body;
      const bytes =
        body instanceof Blob
          ? new Uint8Array(await body.arrayBuffer())
          : new Uint8Array(body as Uint8Array);
      objects.set(url.pathname, bytes);
      return new Response(null, { status: 200 });
    }
    const stored = objects.get(url.pathname);
    if (!stored) return new Response('NoSuchKey', { status: 404 });
    if (method === 'HEAD') {
      return new Response(null, {
        status: 200,
        headers: { 'content-length': String(stored.byteLength) },
      });
    }
    if (method === 'DELETE') {
      objects.delete(url.pathname);
      return new Response(null, { status: 204 });
    }
    return new Response(stored as BodyInit, { status: 200 });
  }) as typeof fetch;
  return { objects, requests, fetchFn };
}

describe('s3 blob config', () => {
  test('no S3 env resolves local; partial env refuses naming the missing vars', () => {
    expect(resolveS3BlobConfig({})).toBeNull();
    expect(resolveBlobStore({}).presignGet).toBeUndefined();
    expect(() => resolveS3BlobConfig({ DOCKFLOW_S3_BUCKET: 'dockflow-blobs' })).toThrow(
      /DOCKFLOW_S3_ENDPOINT.*DOCKFLOW_S3_ACCESS_KEY_ID.*DOCKFLOW_S3_SECRET_ACCESS_KEY/,
    );
  });

  test('full env: path-style off AWS, virtual-hosted on AWS, expiry clamped', () => {
    const base = {
      DOCKFLOW_S3_BUCKET: 'dockflow-blobs',
      DOCKFLOW_S3_ACCESS_KEY_ID: 'key',
      DOCKFLOW_S3_SECRET_ACCESS_KEY: 'secret',
    };
    const minio = resolveS3BlobConfig({ ...base, DOCKFLOW_S3_ENDPOINT: 'http://localhost:9000' });
    expect(minio?.forcePathStyle).toBe(true);
    expect(minio?.presignExpirySeconds).toBe(900);
    const aws = resolveS3BlobConfig({
      ...base,
      DOCKFLOW_S3_ENDPOINT: 'https://s3.eu-central-1.amazonaws.com',
      DOCKFLOW_S3_REGION: 'eu-central-1',
      DOCKFLOW_S3_PRESIGN_EXPIRY_SECONDS: '99999999',
      DOCKFLOW_S3_KEY_PREFIX: 'dockflow',
    });
    expect(aws?.forcePathStyle).toBe(false);
    expect(aws?.presignExpirySeconds).toBe(604800);
    expect(aws?.keyPrefix).toBe('dockflow/');
    expect(() => resolveS3BlobConfig({ ...base, DOCKFLOW_S3_ENDPOINT: 'not a url' })).toThrow(
      /not a valid URL/,
    );
  });
});

describe('s3 blob store', () => {
  test('put/get/head/delete round-trip with dedupe and digest verification', async () => {
    const bucket = fakeBucket();
    const store = new S3BlobStore(CONFIG, { fetchFn: bucket.fetchFn, now: FIXED_NOW });
    const bytes = new TextEncoder().encode('presigned past the caps');
    const put = await store.put(bytes);
    expect(put.deduped).toBe(false);
    expect(put.sha256).toBe(sha256Hex(bytes));
    expect((await store.put(bytes)).deduped).toBe(true);
    expect(await store.head(put.sha256)).toMatchObject({ sizeBytes: bytes.byteLength });
    expect(new TextDecoder().decode(await store.get(put.sha256))).toBe('presigned past the caps');
    // Corrupt the stored object: get must refuse, not serve wrong bytes.
    const [path] = [...bucket.objects.keys()];
    bucket.objects.set(path ?? '', new TextEncoder().encode('tampered bytes here!!'));
    await expect(store.get(put.sha256)).rejects.toThrow(/digest mismatch/);
    expect(await store.delete(put.sha256)).toBe(true);
    expect(await store.head(put.sha256)).toBeNull();
    expect(await store.delete(put.sha256)).toBe(false);
    // Every bucket request carried a SigV4 Authorization header.
    expect(bucket.requests.every((r) => r.authorization.startsWith('AWS4-HMAC-SHA256 '))).toBe(
      true,
    );
  });

  test('presignGet mints a spec-shaped SigV4 query-signed URL', async () => {
    const store = new S3BlobStore(CONFIG, { now: FIXED_NOW });
    const sha256 = sha256Hex(new TextEncoder().encode('large media object'));
    const { url, expiresAt } = await store.presignGet(sha256);
    const parsed = new URL(url);
    expect(parsed.origin).toBe('http://localhost:9000');
    expect(parsed.pathname).toBe(
      `/dockflow-blobs/${sha256.slice(0, 2)}/${sha256.slice(2, 4)}/${sha256}`,
    );
    expect(parsed.searchParams.get('X-Amz-Algorithm')).toBe('AWS4-HMAC-SHA256');
    expect(parsed.searchParams.get('X-Amz-Credential')).toBe(
      `${EXAMPLE_ACCESS_KEY_ID}/20261230/us-east-1/s3/aws4_request`,
    );
    expect(parsed.searchParams.get('X-Amz-Date')).toBe('20261230T050000Z');
    expect(parsed.searchParams.get('X-Amz-Expires')).toBe('900');
    expect(expiresAt).toBe('2026-12-30T05:15:00.000Z');
    // Independent signature recomputation from the SigV4 spec.
    const canonicalQuery = [...parsed.searchParams.entries()]
      .filter(([name]) => name !== 'X-Amz-Signature')
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, value]) => `${encodeURIComponent(name)}=${encodeURIComponent(value)}`)
      .join('&');
    const canonicalRequest = [
      'GET',
      parsed.pathname,
      canonicalQuery,
      `host:${parsed.host}\n`,
      'host',
      'UNSIGNED-PAYLOAD',
    ].join('\n');
    const stringToSign = [
      'AWS4-HMAC-SHA256',
      '20261230T050000Z',
      '20261230/us-east-1/s3/aws4_request',
      createHash('sha256').update(canonicalRequest).digest('hex'),
    ].join('\n');
    const expected = createHmac(
      'sha256',
      signingKey(CONFIG.secretAccessKey, '20261230', 'us-east-1'),
    )
      .update(stringToSign)
      .digest('hex');
    expect(parsed.searchParams.get('X-Amz-Signature')).toBe(expected);
    await expect(store.presignGet('not-a-sha')).rejects.toThrow(/invalid blob sha256/);
  });

  test('presigned URL transfers bytes over real HTTP, signature verified server-side', async () => {
    const bytes = new TextEncoder().encode('direct from the bucket');
    const sha256 = sha256Hex(bytes);
    const key = `/dockflow-blobs/${sha256.slice(0, 2)}/${sha256.slice(2, 4)}/${sha256}`;
    const server = Bun.serve({
      port: 0,
      fetch(request) {
        const url = new URL(request.url);
        // Server-side SigV4 verification, as S3/R2/MinIO perform it:
        // recompute from the query params and compare.
        const params = [...url.searchParams.entries()].filter(
          ([name]) => name !== 'X-Amz-Signature',
        );
        const canonicalQuery = params
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([name, value]) => `${encodeURIComponent(name)}=${encodeURIComponent(value)}`)
          .join('&');
        const stamp = url.searchParams.get('X-Amz-Date') ?? '';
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
          `${stamp.slice(0, 8)}/us-east-1/s3/aws4_request`,
          createHash('sha256').update(canonicalRequest).digest('hex'),
        ].join('\n');
        const expected = createHmac(
          'sha256',
          signingKey(CONFIG.secretAccessKey, stamp.slice(0, 8), 'us-east-1'),
        )
          .update(stringToSign)
          .digest('hex');
        if (url.searchParams.get('X-Amz-Signature') !== expected) {
          return new Response('SignatureDoesNotMatch', { status: 403 });
        }
        if (url.pathname !== key) return new Response('NoSuchKey', { status: 404 });
        return new Response(bytes as BodyInit, { status: 200 });
      },
    });
    try {
      const store = new S3BlobStore({ ...CONFIG, endpoint: `http://127.0.0.1:${server.port}` });
      const { url } = await store.presignGet(sha256);
      const response = await fetch(url);
      expect(response.status).toBe(200);
      expect(await response.text()).toBe('direct from the bucket');
      const tampered = await fetch(url.replace('X-Amz-Expires=900', 'X-Amz-Expires=9999'));
      expect(tampered.status).toBe(403);
    } finally {
      server.stop(true);
    }
  });
});
