/**
 * Secret scan (docs/plans/autonomy.md item 11): deterministic,
 * no-dependency gate against committing credentials — the check that
 * must pass before any push, especially the public DockFlow repo.
 *
 *   bun scripts/secret-scan.ts            tracked files in working tree
 *   bun scripts/secret-scan.ts --history  + every blob reachable from
 *                                         any ref + commit messages
 *   bun scripts/secret-scan.ts --json
 *
 * Findings print rule + path + line + a short hash fingerprint of the
 * matched value — never the value itself. Known false positives go in
 * secret-scan-baseline.yaml as `rule:path:fingerprint` (shrink-only;
 * stale entries warn). Verify runs the tracked-files mode; --history
 * is the pre-push / pre-publication sweep.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { parseYaml } from '../src/lib/parse-yaml';

export interface SecretFinding {
  rule: string;
  path: string;
  line: number;
  fingerprint: string;
}

const MAX_BYTES = 1024 * 1024;

function fingerprint(value: string): string {
  return createHash('sha256').update(value).digest('hex').slice(0, 12);
}

export function shannonEntropy(value: string): number {
  const counts = new Map<string, number>();
  for (const ch of value) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  let entropy = 0;
  for (const count of counts.values()) {
    const p = count / value.length;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}

const PLACEHOLDER =
  /(example|placeholder|changeme|change-me|your[-_]|xxx+|\.\.\.|<[^>]+>|\$\{|process\.env|import\.meta|dummy|sample|redacted|not[-_ ]?a[-_ ]?secret|test[-_]?only)/i;

export function isPlaceholderValue(value: string): boolean {
  return (
    value.length < 16 ||
    PLACEHOLDER.test(value) ||
    /^(.)\1+$/.test(value) ||
    !(/[a-zA-Z]/.test(value) && /[0-9]/.test(value))
  );
}

interface Rule {
  id: string;
  /** Cheap substring prefilter; the regex only runs when present. */
  trigger: string | string[];
  pattern: RegExp;
  /** Return false to treat this match as a placeholder, not a finding. */
  accept?: (match: RegExpExecArray) => boolean;
}

const RULES: Rule[] = [
  {
    id: 'private-key',
    trigger: 'PRIVATE KEY',
    pattern: /-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----(?:\s|\\n)+[A-Za-z0-9+/=]{40,}/g,
  },
  { id: 'aws-access-key', trigger: ['AKIA', 'ASIA'], pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g },
  { id: 'github-token', trigger: 'gh', pattern: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/g },
  { id: 'github-pat', trigger: 'github_pat_', pattern: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g },
  { id: 'gitlab-token', trigger: 'glpat-', pattern: /\bglpat-[\w-]{20,}\b/g },
  { id: 'slack-token', trigger: 'xox', pattern: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g },
  { id: 'google-api-key', trigger: 'AIza', pattern: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  {
    id: 'stripe-key',
    trigger: ['_live_', '_test_'],
    pattern: /\b[sr]k_(?:live|test)_[0-9a-zA-Z]{16,}\b/g,
  },
  { id: 'npm-token', trigger: 'npm_', pattern: /\bnpm_[A-Za-z0-9]{36}\b/g },
  { id: 'pypi-token', trigger: 'pypi-', pattern: /\bpypi-[\w-]{20,}\b/g },
  {
    id: 'ai-provider-key',
    trigger: 'sk-',
    pattern: /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{24,}\b/g,
    accept: (m) => shannonEntropy(m[0]) > 3.5,
  },
  {
    id: 'jwt',
    trigger: 'eyJ',
    pattern: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
  },
  {
    id: 'url-credentials',
    trigger: '://',
    pattern: /\b[a-z][a-z0-9+.-]*:\/\/([^/\s:@'"]+):([^/\s@'"]+)@([^\s/'":]+)/gi,
    accept: (m) => {
      const [, user, password, host] = m;
      if (host === 'localhost' || host === '127.0.0.1' || host === '::1') return false;
      if (!password || password === user) return false;
      return (
        password.length >= 8 &&
        !PLACEHOLDER.test(password) &&
        /[a-zA-Z]/.test(password) &&
        /[0-9]/.test(password)
      );
    },
  },
  {
    id: 'generic-assignment',
    trigger: ['secret', 'password', 'passwd', 'api', 'token'],
    pattern:
      /\b(?:api[_-]?key|client[_-]?secret|access[_-]?token|auth[_-]?token|secret|password|passwd)\b\s*[:=]\s*['"`]([^'"`\s]{16,})['"`]/gi,
    accept: (m) => !isPlaceholderValue(m[1]!) && shannonEntropy(m[1]!) > 3.5,
  },
];

/** Tracked filenames that are credentials by themselves. */
export function credentialFilenameRule(filePath: string): string | null {
  const base = path.posix.basename(filePath);
  if (/^\.env(\..+)?$/.test(base) && !/\.(example|sample|template)$/.test(base)) {
    return 'tracked-env-file';
  }
  if (/^(id_rsa|id_ed25519|id_ecdsa|credentials\.json)$/.test(base)) {
    return 'tracked-credential-file';
  }
  if (/\.(pem|key|p12|pfx)$/.test(base)) return 'tracked-credential-file';
  return null;
}

export function scanText(filePath: string, text: string): SecretFinding[] {
  const findings: SecretFinding[] = [];
  const nameRule = credentialFilenameRule(filePath);
  if (nameRule) {
    findings.push({ rule: nameRule, path: filePath, line: 0, fingerprint: fingerprint(filePath) });
  }
  if (text.includes('\0')) return findings;
  const lines = text.split('\n');
  const lower = text.toLowerCase();
  for (const rule of RULES) {
    const triggers = Array.isArray(rule.trigger) ? rule.trigger : [rule.trigger];
    if (!triggers.some((t) => lower.includes(t.toLowerCase()))) continue;
    rule.pattern.lastIndex = 0;
    for (const match of text.matchAll(rule.pattern)) {
      if (rule.accept && !rule.accept(match)) continue;
      const index = match.index ?? 0;
      const line = text.slice(0, index).split('\n').length;
      // A match on a line that itself says "example/placeholder" is
      // documentation, unless it is a real-format provider token.
      if (rule.id === 'generic-assignment' && PLACEHOLDER.test(lines[line - 1] ?? '')) continue;
      findings.push({
        rule: rule.id,
        path: filePath,
        line,
        fingerprint: fingerprint(match[0]),
      });
    }
  }
  return findings;
}

export function baselineKey(finding: SecretFinding): string {
  return `${finding.rule}:${finding.path}:${finding.fingerprint}`;
}

function gitSync(root: string, args: string[], input?: string): Buffer {
  const proc = Bun.spawnSync(['git', ...args], {
    cwd: root,
    stdin: input === undefined ? undefined : new TextEncoder().encode(input),
    stdout: 'pipe',
    stderr: 'pipe',
  });
  if (proc.exitCode !== 0) {
    throw new Error(`git ${args[0]} failed: ${proc.stderr.toString().slice(0, 400)}`);
  }
  return Buffer.from(proc.stdout);
}

function scanTracked(root: string): { findings: SecretFinding[]; scanned: number } {
  const files = gitSync(root, ['ls-files', '-z']).toString().split('\0').filter(Boolean);
  const findings: SecretFinding[] = [];
  let scanned = 0;
  for (const file of files) {
    const nameRule = credentialFilenameRule(file);
    if (nameRule) {
      findings.push({ rule: nameRule, path: file, line: 0, fingerprint: fingerprint(file) });
      continue;
    }
    const full = path.join(root, file);
    if (!existsSync(full)) continue;
    const stat = statSync(full);
    // Tracked symlinks can point at directories (root `docs` ->
    // `.agents/notes`); only regular files carry scannable content.
    if (!stat.isFile() || stat.size > MAX_BYTES) continue;
    scanned++;
    findings.push(...scanText(file, readFileSync(full, 'utf8')));
  }
  return { findings, scanned };
}

function scanHistory(root: string): { findings: SecretFinding[]; scanned: number } {
  // Every blob reachable from any ref, deduped by object id, with the
  // first path it was seen at. cat-file --batch streams contents so
  // memory stays bounded by the largest single blob we accept.
  const objects = gitSync(root, ['rev-list', '--objects', '--all']).toString().split('\n');
  const pathByOid = new Map<string, string>();
  for (const line of objects) {
    const space = line.indexOf(' ');
    if (space === -1) continue;
    const oid = line.slice(0, space);
    if (!pathByOid.has(oid)) pathByOid.set(oid, line.slice(space + 1));
  }
  const checks = gitSync(
    root,
    ['cat-file', '--batch-check=%(objectname) %(objecttype) %(objectsize)'],
    [...pathByOid.keys()].join('\n'),
  )
    .toString()
    .split('\n');
  const blobs: { oid: string; size: number }[] = [];
  for (const line of checks) {
    const [oid, type, size] = line.split(' ');
    if (oid && type === 'blob' && Number(size) <= MAX_BYTES)
      blobs.push({ oid, size: Number(size) });
  }
  const findings: SecretFinding[] = [];
  const chunk = 2000;
  for (let i = 0; i < blobs.length; i += chunk) {
    const slice = blobs.slice(i, i + chunk);
    const out = gitSync(root, ['cat-file', '--batch'], slice.map((b) => b.oid).join('\n'));
    let offset = 0;
    for (const blob of slice) {
      const headerEnd = out.indexOf(0x0a, offset);
      const content = out.subarray(headerEnd + 1, headerEnd + 1 + blob.size);
      offset = headerEnd + 1 + blob.size + 1; // trailing LF after contents
      const filePath = pathByOid.get(blob.oid) ?? blob.oid;
      findings.push(...scanText(filePath, content.toString('utf8')));
    }
  }
  const messages = gitSync(root, ['log', '--all', '--format=%B%x00']).toString();
  findings.push(...scanText('(commit messages)', messages));
  // Same secret in many historical versions of one file = one finding.
  const deduped = [...new Map(findings.map((f) => [baselineKey(f), f])).values()];
  return { findings: deduped, scanned: blobs.length };
}

if (import.meta.main) {
  const root = path.resolve(import.meta.dir, '..');
  const history = process.argv.includes('--history');
  const asJson = process.argv.includes('--json');
  const tracked = scanTracked(root);
  const all = history ? scanHistory(root) : { findings: [], scanned: 0 };
  const findings = [...tracked.findings, ...all.findings];
  const deduped = [...new Map(findings.map((f) => [baselineKey(f), f])).values()];

  const baselinePath = path.join(root, 'secret-scan-baseline.yaml');
  const baseline: string[] = existsSync(baselinePath)
    ? (parseYaml<{ items?: string[] }>(readFileSync(baselinePath, 'utf8')).items ?? [])
    : [];
  const allowed = new Set(baseline);
  const fresh = deduped.filter((f) => !allowed.has(baselineKey(f)));
  const stale = baseline.filter((item) => !deduped.some((f) => baselineKey(f) === item));

  if (asJson) {
    console.log(
      JSON.stringify(
        { scannedTracked: tracked.scanned, scannedBlobs: all.scanned, fresh, stale },
        null,
        2,
      ),
    );
  } else {
    for (const f of fresh) {
      console.log(`FAIL ${f.rule} ${f.path}:${f.line} (fingerprint ${f.fingerprint})`);
    }
    for (const item of stale) {
      console.log(`warn stale baseline entry ${item} — shrink secret-scan-baseline.yaml`);
    }
    console.log(
      `secret-scan: ${tracked.scanned} tracked files${history ? ` + ${all.scanned} history blobs` : ''}, ` +
        `${fresh.length} finding(s), ${deduped.length - fresh.length} allowlisted, ${stale.length} stale`,
    );
  }
  if (fresh.length) process.exit(1);
}
