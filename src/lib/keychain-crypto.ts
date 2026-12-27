import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { argon2idAsync } from '@noble/hashes/argon2.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { ZxcvbnFactory } from '@zxcvbn-ts/core';
import type { ItemPayload, KdfParams, KeychainItemType, VaultRecord } from './keychain-types';

/**
 * Keychain cryptography — everything happens client-side; the server only
 * stores ciphertext.
 *
 * Design (envelope encryption):
 * - A random 32-byte **vault key** encrypts every item payload with
 *   XChaCha20-Poly1305 and a fresh 24-byte nonce per encryption. The item
 *   id + type are bound as AAD, so ciphertexts cannot be transplanted
 *   between items.
 * - The vault key is **wrapped** (same AEAD) under a key-encryption key
 *   derived from the vault password with Argon2id (t=3, m=64 MiB, p=1;
 *   parameters + salt stored with the vault so they can be raised).
 *   Changing the password only re-wraps the vault key.
 * - A **recovery key** (160-bit Crockford base32, shown once) wraps the
 *   vault key a second time. It is high-entropy, so its wrapping key is
 *   derived with HKDF-SHA256 rather than a password KDF.
 * - Plaintext metadata (title/username/urls/folder/tags) is stored
 *   unencrypted for search; see `keychain-types.ts` for the tradeoff.
 */

export const DEFAULT_KDF_PARAMS: KdfParams = {
  algorithm: 'argon2id',
  t: 3,
  m: 64 * 1024,
  p: 1,
  dkLen: 32,
  version: 1,
};

const VAULT_KEY_AAD = 'dockflow-keychain:vault-key:v1';
const RECOVERY_AAD = 'dockflow-keychain:recovery-key:v1';
const EXPORT_AAD = 'dockflow-keychain:export:v1';

// --- byte / encoding helpers -------------------------------------------------

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export function base64UrlToBytes(value: string): Uint8Array {
  const base64 = value.replaceAll('-', '+').replaceAll('_', '/');
  return base64ToBytes(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
}

export function utf8(text: string): Uint8Array {
  return encoder.encode(text);
}

function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

// --- AEAD envelope -----------------------------------------------------------

/** Encrypt and return base64(nonce || ciphertext). Nonce is always fresh. */
function seal(key: Uint8Array, plaintext: Uint8Array, aad: string): string {
  const nonce = randomBytes(24);
  const ciphertext = xchacha20poly1305(key, nonce, utf8(aad)).encrypt(plaintext);
  return bytesToBase64(concatBytes(nonce, ciphertext));
}

/** Decrypt base64(nonce || ciphertext); throws on wrong key / tampering. */
function open(key: Uint8Array, sealed: string, aad: string): Uint8Array {
  const bytes = base64ToBytes(sealed);
  if (bytes.length <= 24) throw new Error('Ciphertext too short');
  return xchacha20poly1305(key, bytes.slice(0, 24), utf8(aad)).decrypt(bytes.slice(24));
}

// --- key derivation ----------------------------------------------------------

export async function deriveKek(
  password: string,
  salt: Uint8Array,
  params: KdfParams,
  onProgress?: (progress: number) => void,
): Promise<Uint8Array> {
  return argon2idAsync(utf8(password), salt, {
    t: params.t,
    m: params.m,
    p: params.p,
    dkLen: params.dkLen,
    onProgress,
  });
}

function deriveRecoveryKek(recoveryKeyBytes: Uint8Array, salt: Uint8Array): Uint8Array {
  return hkdf(sha256, recoveryKeyBytes, salt, utf8('dockflow-keychain:recovery-kek:v1'), 32);
}

// --- recovery key (Crockford base32, 160-bit) --------------------------------

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function generateRecoveryKey(): { display: string; bytes: Uint8Array } {
  const bytes = randomBytes(20);
  let bits = 0;
  let value = 0;
  let encoded = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      encoded += CROCKFORD[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) encoded += CROCKFORD[(value << (5 - bits)) & 31];
  const groups = encoded.match(/.{1,4}/g) ?? [];
  return { display: groups.join('-'), bytes };
}

/** Parse a typed recovery key; tolerant of dashes, spaces and O/I/L typos. */
export function parseRecoveryKey(input: string): Uint8Array {
  const normalized = input
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .replaceAll('O', '0')
    .replace(/[IL]/g, '1');
  if (normalized.length !== 32) throw new Error('Recovery key must be 32 characters');
  const bytes = new Uint8Array(20);
  let bits = 0;
  let value = 0;
  let index = 0;
  for (const char of normalized) {
    const digit = CROCKFORD.indexOf(char);
    if (digit < 0) throw new Error(`Invalid recovery key character: ${char}`);
    value = (value << 5) | digit;
    bits += 5;
    if (bits >= 8) {
      bytes[index++] = (value >>> (bits - 8)) & 0xff;
      bits -= 8;
    }
  }
  return bytes;
}

// --- vault lifecycle ---------------------------------------------------------

export interface CreatedVault {
  vaultKey: Uint8Array;
  recoveryKeyDisplay: string;
  record: Omit<VaultRecord, 'id' | 'createdAt' | 'updatedAt'>;
}

/** Create a fresh vault: random vault key wrapped by password + recovery key. */
export async function createVault(
  password: string,
  params: KdfParams = DEFAULT_KDF_PARAMS,
  onProgress?: (progress: number) => void,
): Promise<CreatedVault> {
  const vaultKey = randomBytes(32);
  const kdfSalt = randomBytes(16);
  const kek = await deriveKek(password, kdfSalt, params, onProgress);
  const recovery = generateRecoveryKey();
  const recoverySalt = randomBytes(16);
  const record: CreatedVault['record'] = {
    kdfSalt: bytesToBase64(kdfSalt),
    kdfParams: params,
    wrappedKey: seal(kek, vaultKey, VAULT_KEY_AAD),
    recoverySalt: bytesToBase64(recoverySalt),
    recoveryWrappedKey: seal(
      deriveRecoveryKek(recovery.bytes, recoverySalt),
      vaultKey,
      RECOVERY_AAD,
    ),
  };
  kek.fill(0);
  return { vaultKey, recoveryKeyDisplay: recovery.display, record };
}

/** Unlock with the vault password. Throws when the password is wrong. */
export async function unlockVault(
  record: Pick<VaultRecord, 'kdfSalt' | 'kdfParams' | 'wrappedKey'>,
  password: string,
  onProgress?: (progress: number) => void,
): Promise<Uint8Array> {
  const kek = await deriveKek(
    password,
    base64ToBytes(record.kdfSalt),
    record.kdfParams,
    onProgress,
  );
  try {
    return open(kek, record.wrappedKey, VAULT_KEY_AAD);
  } finally {
    kek.fill(0);
  }
}

/** Unlock with the recovery key. Throws when the key is wrong. */
export function unlockVaultWithRecoveryKey(
  record: Pick<VaultRecord, 'recoverySalt' | 'recoveryWrappedKey'>,
  recoveryKeyDisplay: string,
): Uint8Array {
  const recoveryBytes = parseRecoveryKey(recoveryKeyDisplay);
  const kek = deriveRecoveryKek(recoveryBytes, base64ToBytes(record.recoverySalt));
  try {
    return open(kek, record.recoveryWrappedKey, RECOVERY_AAD);
  } finally {
    kek.fill(0);
    recoveryBytes.fill(0);
  }
}

/** Re-wrap the vault key under a new password (fresh salt). */
export async function rewrapVaultKey(
  vaultKey: Uint8Array,
  newPassword: string,
  params: KdfParams = DEFAULT_KDF_PARAMS,
): Promise<Pick<VaultRecord, 'kdfSalt' | 'kdfParams' | 'wrappedKey'>> {
  const kdfSalt = randomBytes(16);
  const kek = await deriveKek(newPassword, kdfSalt, params);
  try {
    return {
      kdfSalt: bytesToBase64(kdfSalt),
      kdfParams: params,
      wrappedKey: seal(kek, vaultKey, VAULT_KEY_AAD),
    };
  } finally {
    kek.fill(0);
  }
}

/** Issue a fresh recovery key and re-wrap; the old one stops working. */
export function rotateRecoveryKey(vaultKey: Uint8Array): {
  recoveryKeyDisplay: string;
  recoverySalt: string;
  recoveryWrappedKey: string;
} {
  const recovery = generateRecoveryKey();
  const recoverySalt = randomBytes(16);
  return {
    recoveryKeyDisplay: recovery.display,
    recoverySalt: bytesToBase64(recoverySalt),
    recoveryWrappedKey: seal(
      deriveRecoveryKek(recovery.bytes, recoverySalt),
      vaultKey,
      RECOVERY_AAD,
    ),
  };
}

// --- item payloads -----------------------------------------------------------

function itemAad(itemId: string, type: KeychainItemType): string {
  return `dockflow-keychain:item:v1:${itemId}:${type}`;
}

export function encryptItemPayload(
  vaultKey: Uint8Array,
  itemId: string,
  type: KeychainItemType,
  payload: ItemPayload,
): string {
  return seal(vaultKey, utf8(JSON.stringify(payload)), itemAad(itemId, type));
}

export function decryptItemPayload(
  vaultKey: Uint8Array,
  itemId: string,
  type: KeychainItemType,
  encryptedPayload: string,
): ItemPayload {
  const plaintext = open(vaultKey, encryptedPayload, itemAad(itemId, type));
  return JSON.parse(decoder.decode(plaintext)) as ItemPayload;
}

// --- encrypted export envelope ----------------------------------------------

/**
 * Password-protected export: the export password derives a KEK that wraps
 * the vault key; item ciphertexts are copied as-is, so an export can be
 * imported into any vault (the importer re-encrypts under its own key).
 */
export interface EncryptedExport {
  format: 'dockflow-keychain-export';
  version: 1;
  exportedAt: string;
  kdfSalt: string;
  kdfParams: KdfParams;
  wrappedKey: string;
  items: Array<{
    id: string;
    type: KeychainItemType;
    title: string;
    username: string;
    urls: string[];
    folder: string;
    tags: string[];
    favourite: boolean;
    encryptedPayload: string;
  }>;
}

export async function buildEncryptedExport(
  vaultKey: Uint8Array,
  items: EncryptedExport['items'],
  exportPassword: string,
  params: KdfParams = DEFAULT_KDF_PARAMS,
): Promise<EncryptedExport> {
  const kdfSalt = randomBytes(16);
  const kek = await deriveKek(exportPassword, kdfSalt, params);
  try {
    return {
      format: 'dockflow-keychain-export',
      version: 1,
      exportedAt: new Date().toISOString(),
      kdfSalt: bytesToBase64(kdfSalt),
      kdfParams: params,
      wrappedKey: seal(kek, vaultKey, EXPORT_AAD),
      items,
    };
  } finally {
    kek.fill(0);
  }
}

/** Recover the export's vault key; throws on a wrong export password. */
export async function openEncryptedExport(
  data: EncryptedExport,
  exportPassword: string,
): Promise<Uint8Array> {
  const kek = await deriveKek(exportPassword, base64ToBytes(data.kdfSalt), data.kdfParams);
  try {
    return open(kek, data.wrappedKey, EXPORT_AAD);
  } finally {
    kek.fill(0);
  }
}

// --- password generator + strength -------------------------------------------

export interface GeneratorOptions {
  length: number;
  lowercase: boolean;
  uppercase: boolean;
  digits: boolean;
  symbols: boolean;
  avoidAmbiguous: boolean;
}

export const DEFAULT_GENERATOR_OPTIONS: GeneratorOptions = {
  length: 20,
  lowercase: true,
  uppercase: true,
  digits: true,
  symbols: true,
  avoidAmbiguous: false,
};

const CHAR_SETS = {
  lowercase: 'abcdefghijklmnopqrstuvwxyz',
  uppercase: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  digits: '0123456789',
  symbols: '!@#$%^&*()-_=+[]{};:,.<>?',
};
const AMBIGUOUS = /[Il1O0|`'"]/g;

/** Uniform index in [0, bound) via rejection sampling (no modulo bias). */
function randomIndex(bound: number): number {
  const limit = Math.floor(256 / bound) * bound;
  const byte = new Uint8Array(1);
  do {
    crypto.getRandomValues(byte);
  } while (byte[0] >= limit);
  return byte[0] % bound;
}

export function generatePassword(options: GeneratorOptions): string {
  const sets = (Object.keys(CHAR_SETS) as Array<keyof typeof CHAR_SETS>)
    .filter((key) => options[key])
    .map((key) => (options.avoidAmbiguous ? CHAR_SETS[key].replace(AMBIGUOUS, '') : CHAR_SETS[key]))
    .filter((set) => set.length > 0);
  if (sets.length === 0) throw new Error('Select at least one character set');
  const alphabet = sets.join('');
  const length = Math.max(options.length, sets.length);
  const chars: string[] = [];
  // Guarantee at least one character from every selected set, then fill.
  for (const set of sets) chars.push(set[randomIndex(set.length)]);
  while (chars.length < length) chars.push(alphabet[randomIndex(alphabet.length)]);
  // Fisher–Yates shuffle so guaranteed characters are not at the front.
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

const PASSPHRASE_WORDS =
  'anchor apple arrow atlas autumn bacon badge bamboo banjo basil beacon birch bishop blanket breeze bridge brook bubble bucket butter cabin cactus camel candle canyon carpet castle cedar chalk charm cherry chestnut cider cinnamon circle citadel clover cobalt comet compass copper coral cosmos cottage coyote crater creek cricket crystal cypress dagger daisy dawn delta desert diamond dolphin domino dragon drift dune dusk eagle ember emerald engine falcon fern ferry fiber fiddle fjord flame flint flora foam fog forest fossil fountain foxglove frost galaxy garden garnet gentle glacier glen glimmer globe golden goose granite grape grove harbor harvest hazel heron hill holly honey horizon horn husk icicle icon igloo indigo ink iris iron island ivory jade jaguar jasper jazz jewel juniper kayak keel kelp kettle kiln kindle kite kiwi lagoon lake lamp lantern larch laser laurel lava leaf lemon leopard lever lilac lily linen lion lizard llama lobster lodge lotus lunar lynx magnet magnolia mango maple marble marina market marmot marsh mason meadow melon mercury mesa meteor mica millet mimosa mint mirage mist mocha monarch moon moose morning moss moth mountain mouse mulberry muse mushroom music myrtle nectar needle nest nettle nickel night noble nomad north notch nova nutmeg oak oasis oat ocean october olive olympic onyx opal opera orbit orchard orchid oregano otter oven owl oxide oyster paddle palace palm panda panel panther papaya parcel park parsley parsnip pasture patch path patio peach peak peanut pearl pebble pecan pelican penguin penny pepper perch petal pewter pheasant piano pickle picnic pier pigeon pine pink pioneer piper planet plaster plateau plaza plum plume pocket poem poet polar pollen pond pony poplar poppy porcupine portal possum potato pottery prairie prism puddle puffin pumpkin pupil puppy purple pyramid quail quartz quest quill quilt rabbit raccoon radar radio raft rain raisin rally ramp ranch raven reed reef reel regent relay relic remedy ribbon rice ridge rifle ripple river rivet road robin rocket rodeo rogue roof rook root rope rosemary rose rotor rover rowan ruby rudder rug ruin ruler rumble runner rural rustic saddle safari sage sail salmon salon salsa salt salute sand sapphire sardine sash satin sauna savanna scale scarlet scent school science scorpion scout scrap screen script scrub sculpt sea seal search season seat secret sedge seed seeker segment senior sensor sepia sequoia serpent serum seven shadow shale shallow shamrock shape shard shark sharp sheaf shed shell sheriff shield shift shine ship shiver shoal shore short shout shovel shower shrine shrub shuttle shy sickle side sieve sight signal silk silver simple sinter siren sister skate sketch ski skill skin skirt sky slate sled sleep slice slide slim sling slip slope slot slow slug small smart smile smoke smooth snack snail snake snap snare snow snug soap soccer soda sofa solar soldier solid solo sonnet soot sorrel sort soul sound soup south space spade span spark sparrow speak spear special speed spell sphere spice spider spike spin spirit splash split sponge spoon sport spot spray spring spruce spur squash stable stadium staff stage stair stake stamp stand star start state static station statue steady steam steel steep steer stem step stern stew stick still sting stock stone stool stoop stop store storm story stove strand strap straw stream street stress stretch stride strike string strip strive stroll strong structure studio study stuff stump style suave subject subtle suburb success such sudden suffer sugar suite sulfur summer summit sun sunset super supper supreme surf surge survey survive suspect swamp swan swarm sway swear sweat sweep sweet swell swift swim swing switch sword symbol syrup table tackle tactic tail talent talk tall talon tame tank tape target taro task taste tattoo tavern taxi teach teak team teapot tear tease teddy teen teeter tell temple tempo tenant tender tennis tenor tent term terrace test text thank thaw theater theme theory thermal thick thief thigh thin thing think third thistle thorn thorough thought thousand thread threat three thrill thrive throat throne throw thrush thumb thunder ticket tide tiger tight tile till timber time tin tingle tint tiny tire tissue titan toast tobacco today toddler toe tofu together token tomato tomb tone tongue tonic tool tooth topaz topic torch tornado tortoise toss total touch tough tour towel tower town toy trace track trade trail train trait tramp transfer trap travel tray tread treasure treat tree trek trench trend trial tribe trick trigger trim trio trip triumph troop trophy trout truce truck true trumpet trunk trust truth try tub tulip tumble tuna tune tunnel turkey turn turtle tutor tusk twig twin twirl twist two type typical umber umbrella uncle under undo unfair union unique unit universe unknown unlock until unusual update upgrade uphold upon upper urban urge usage use useful usual utility utmost vacant vacuum vague valley valve van vanilla vapor various vase vast vault vector velvet vendor venture venue verb verdict verse version very vessel vest veteran vex vibrant vice victory video view village vine vintage vinyl viola violet violin virtual virus visa vision visit visual vital vivid vocal voice void volcano volt volume vote voyage wade wafer wage wagon waist wait wake walk wall walnut walrus wand want warble ward warm warn warp wash wasp waste watch water wave wax way weak wealth weapon wear weasel weather weave wedge weed week weep weigh weird welcome weld well west wet whale wharf wheat wheel when where whip whirl whisper whistle white whole wide width wife wild willow winch wind window wine wing wink winter wipe wire wisdom wise wish wit witness wolf woman wonder wood wool word work world worry worth wrap wrath wreath wreck wrench wrist write wrong yard yarn year yellow yield yoga yogurt yoke yolk young youth zebra zenith zero zest zinc zipper zone zoo'.split(
    ' ',
  );

export function generatePassphrase(wordCount = 5, separator = '-'): string {
  const words: string[] = [];
  for (let i = 0; i < wordCount; i++) {
    words.push(PASSPHRASE_WORDS[randomIndex(PASSPHRASE_WORDS.length)]);
  }
  return words.join(separator);
}

const zxcvbn = new ZxcvbnFactory();

/**
 * Small embedded denylist: @zxcvbn-ts/core ships without language
 * dictionaries (those are separate packages), so on its own it rates
 * "password" as merely weak-ish. Cap the score for known-common passwords.
 */
const COMMON_PASSWORDS = new Set(
  'password 123456 123456789 12345 qwerty password1 12345678 111111 123123 1234567890 1234567 qwerty123 000000 1q2w3e4r aa123456 abc123 password123 iloveyou 1q2w3e4r5t qwertyuiop football monkey dragon master sunshine princess letmein shadow superman michael ninja mustang password123456 charlie jordan taylor computer michelle jessica pepper 1111 zxcvbn 123321 qwerty1 123qwe qazwsx 654321 7777777 123456a starwars whatever freedom trustno1 baseball soccer hockey killer george crazy pepper1 ginger marlboro diamond golden silver copper bronze ironman batman login admin welcome hello secret passw0rd p@ssw0rd changeme default guest user test demo root toor alpine ubuntu debian'.split(
    ' ',
  ),
);

export interface PasswordStrength {
  /** 0 (very weak) – 4 (very strong), zxcvbn scale. */
  score: number;
  guessesLog10: number;
  warning: string;
  suggestions: string[];
}

export function passwordStrength(password: string): PasswordStrength {
  if (!password) return { score: 0, guessesLog10: 0, warning: '', suggestions: [] };
  const result = zxcvbn.check(password);
  let score = result.score;
  let warning = result.feedback.warning ?? '';
  if (COMMON_PASSWORDS.has(password.toLowerCase())) {
    score = 0;
    warning = 'This is a very common password.';
  }
  return {
    score,
    guessesLog10: result.guessesLog10,
    warning,
    suggestions: result.feedback.suggestions ?? [],
  };
}

// --- HIBP k-anonymity ---------------------------------------------------------

export interface HibpRange {
  prefix: string;
  suffix: string;
}

/**
 * SHA-1 the password locally and split into the 5-char prefix that may
 * leave the device and the suffix that never does (HIBP range API).
 */
export async function hibpRangeForPassword(password: string): Promise<HibpRange> {
  const digest = await crypto.subtle.digest('SHA-1', utf8(password) as BufferSource);
  const hex = [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return { prefix: hex.slice(0, 5), suffix: hex.slice(5) };
}

/** Count occurrences of `suffix` in a HIBP range response body. */
export function hibpCountInRange(rangeBody: string, suffix: string): number {
  for (const line of rangeBody.split('\n')) {
    const [candidate, count] = line.trim().split(':');
    if (candidate === suffix) return Number.parseInt(count, 10) || 0;
  }
  return 0;
}

// --- clipboard + auto-lock ----------------------------------------------------

let clipboardTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Copy a secret and clear the clipboard after `clearAfterSeconds`
 * (0 = never). Before clearing we try to read the clipboard back and only
 * clear when it still holds our secret, so a later user copy survives;
 * when read-back is denied we clear unconditionally (security-first).
 */
export async function copySecret(text: string, clearAfterSeconds: number): Promise<void> {
  // Through the clipboard API with history disabled: secrets must never
  // land in clipboard history (localStorage/Postgres).
  const { writeClipboardText, readClipboardText } = await import('./clipboard');
  await writeClipboardText(text, { history: false, quiet: true });
  if (clipboardTimer) clearTimeout(clipboardTimer);
  if (clearAfterSeconds <= 0) return;
  clipboardTimer = setTimeout(() => {
    void (async () => {
      const current = await readClipboardText({ quiet: true }).catch(() => null);
      if (current !== null && current !== text) return;
      // Read-back denied (null): fall through and clear anyway.
      await writeClipboardText('', { history: false, quiet: true }).catch(() => undefined);
    })();
  }, clearAfterSeconds * 1000);
}

/**
 * Idle auto-lock: calls `onLock` after `minutes` without pointer/keyboard
 * activity (0 = disabled). Returns a dispose function.
 */
export function startAutoLock(minutes: number, onLock: () => void): () => void {
  if (minutes <= 0 || typeof window === 'undefined') return () => undefined;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const arm = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(onLock, minutes * 60_000);
  };
  const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
  for (const event of events) window.addEventListener(event, arm, { passive: true });
  arm();
  return () => {
    if (timer) clearTimeout(timer);
    for (const event of events) window.removeEventListener(event, arm);
  };
}
