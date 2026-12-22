// Packaged static sites (spec/site-manifest.md).
import { sha256 } from '@noble/hashes/sha2.js';
import { protocol } from '../generated/protocol';
import { asciiBytes, codePointLength, utf8Decode, utf8Length } from './bytes';
import { cidLength, isCid } from './cid';
import type { Limits } from './config';
import { BinfireError } from './errors';

/** Largest manifest accepted, in bytes. */
export const MAX_MANIFEST_BYTES = protocol.siteManifestMaxBytes;

export type SiteLimits = Pick<Limits, 'maxSiteFiles' | 'maxSiteFileBytes' | 'maxSiteTotalBytes'>;

export interface SiteFile {
  cid: string;
  type: string;
  size: number;
}

/** A validated manifest. `files` has no prototype, so any path is a safe key. */
export interface SiteManifest {
  format: typeof protocol.siteManifestFormat;
  version: typeof protocol.siteManifestVersion;
  name: string;
  entry: string;
  files: Readonly<Record<string, SiteFile>>;
  /** Display-only provenance, when present. */
  source?: Readonly<Record<string, unknown>>;
  /** Sum of file sizes. */
  totalBytes: number;
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const hasControl = (s: string): boolean => /[\u0000-\u001f\u007f]/.test(s);

/** True when `path` is a valid site file path (spec/site-manifest.md, "Paths"). */
export function isValidSitePath(path: string): boolean {
  const n = utf8Length(path);
  if (n < 1 || n > 1024) return false;
  if (path.startsWith('/') || path.endsWith('/')) return false;
  for (const segment of path.split('/')) {
    const len = utf8Length(segment);
    if (len < 1 || len > 255) return false;
    if (segment === '.' || segment === '..') return false;
    if (/[\\:?#]/.test(segment) || hasControl(segment)) return false;
  }
  return true;
}

/**
 * Validates manifest bytes in spec order and returns the parsed manifest.
 * Throws `BinfireError` with the first failing check's code.
 */
export function validateManifest(bytes: Uint8Array, limits: SiteLimits): SiteManifest {
  // 1. Size, UTF-8, JSON object.
  if (bytes.length > MAX_MANIFEST_BYTES) throw new BinfireError('bad-manifest', 'too big');
  const text = utf8Decode(bytes);
  if (text === null) throw new BinfireError('bad-manifest', 'not UTF-8');
  let doc: unknown;
  try {
    doc = JSON.parse(text);
  } catch {
    throw new BinfireError('bad-manifest', 'not JSON');
  }
  if (!isObject(doc)) throw new BinfireError('bad-manifest', 'not an object');

  // 2. Format and version.
  if (doc.format !== protocol.siteManifestFormat || doc.version !== protocol.siteManifestVersion) throw new BinfireError('bad-manifest', 'format');

  // 3. Name.
  const name = doc.name;
  if (typeof name !== 'string' || name.length === 0 || codePointLength(name) > 200)
    throw new BinfireError('bad-manifest', 'name');

  // 4. Files object, then key count.
  const files = doc.files;
  if (!isObject(files)) throw new BinfireError('bad-manifest', 'files');
  const paths = Object.keys(files);
  if (paths.length === 0 || paths.length > limits.maxSiteFiles) throw new BinfireError('too-many-files');

  // 5. Paths.
  for (const p of paths) if (!isValidSitePath(p)) throw new BinfireError('bad-path', p);
  const lowered = new Set<string>();
  for (const p of paths) {
    const key = p.replace(/[A-Z]/g, c => c.toLowerCase());
    if (lowered.has(key)) throw new BinfireError('duplicate-path', p);
    lowered.add(key);
  }

  // 6. Per-file checks, each over all files before the next (step-major), so
  // the error does not depend on JSON key order.
  const entries = paths.map(p => [p, files[p]] as const);
  for (const [p, f] of entries) if (!isObject(f)) throw new BinfireError('bad-manifest', `file ${p}`);
  const objs = entries as unknown as (readonly [string, Record<string, unknown>])[];
  for (const [p, f] of objs) if (typeof f.cid !== 'string' || !isCid(f.cid)) throw new BinfireError('invalid-cid', p);
  for (const [p, { type }] of objs)
    if (typeof type !== 'string' || type.length === 0 || codePointLength(type) > 100 || hasControl(type) || type.includes(' '))
      throw new BinfireError('bad-manifest', `type of ${p}`);
  for (const [p, { cid, size }] of objs)
    if (typeof size !== 'number' || !Number.isInteger(size) || size !== cidLength(cid as string))
      throw new BinfireError('size-mismatch', p);
  const out: Record<string, SiteFile> = Object.create(null);
  let total = 0;
  for (const [p, { cid, type, size }] of objs) {
    if ((size as number) > limits.maxSiteFileBytes) throw new BinfireError('too-large', p);
    total += size as number;
    out[p] = { cid: cid as string, type: type as string, size: size as number };
  }

  // 7. Total.
  if (total > limits.maxSiteTotalBytes) throw new BinfireError('too-large', 'total');

  // 8. Entry.
  const entry = doc.entry;
  if (typeof entry !== 'string' || !Object.prototype.hasOwnProperty.call(out, entry))
    throw new BinfireError('missing-entry');

  // 9. Source (display only).
  const source = doc.source;
  if (source !== undefined && !isObject(source)) throw new BinfireError('bad-manifest', 'source');

  return {
    format: protocol.siteManifestFormat,
    version: protocol.siteManifestVersion,
    name,
    entry,
    files: out,
    ...(source !== undefined ? { source: source as Record<string, unknown> } : {}),
    totalBytes: total,
  };
}

const BASE32 = 'abcdefghijklmnopqrstuvwxyz234567';

/** RFC 4648 base32, lower case, no padding. */
export function base32Lower(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    value = ((value << 8) | bytes[i]) & 0xffff;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
  return out;
}

/** `lowercase(base32(SHA-256(ascii(manifestCid))))`: 52 characters, one DNS label. */
export function siteId(manifestCid: string): string {
  return base32Lower(sha256(asciiBytes(manifestCid)));
}
