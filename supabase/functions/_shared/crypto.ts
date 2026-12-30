/**
 * crypto.ts — Utilitas Kriptografi Aman (Deno Web Crypto API Native)
 * - PBKDF2-SHA256 + salt acak 16 byte untuk PIN pengguna & password Super Admin
 * - SHA-256 hex untuk token sesi (token mentah tidak pernah disimpan di DB)
 * - Generator ID sortable berbasis waktu & Kode Toko unik (TB-XXXX)
 */

const encoder = new TextEncoder();

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function randomHex(byteLength = 16): string {
  const buf = new Uint8Array(byteLength);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(input));
  return bytesToHex(new Uint8Array(digest));
}

export async function hashSecret(secret: string, saltHex?: string): Promise<{ hash: string; salt: string }> {
  const salt = saltHex || randomHex(16);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: hexToBytes(salt),
      iterations: 100000,
      hash: 'SHA-256'
    },
    keyMaterial,
    256
  );
  return { hash: bytesToHex(new Uint8Array(derivedBits)), salt };
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function verifySecret(secret: string, storedHash: string, saltHex: string): Promise<boolean> {
  if (!secret || !storedHash || !saltHex) return false;
  const { hash } = await hashSecret(secret, saltHex);
  return constantTimeEqual(hash, storedHash);
}

export function generateSessionToken(): string {
  return randomHex(32);
}

export function generateSortableId(prefix: string): string {
  const now = new Date();
  const pad = (n: number, len = 2) => String(n).padStart(len, '0');
  const stamp = [
    now.getUTCFullYear(),
    pad(now.getUTCMonth() + 1),
    pad(now.getUTCDate()),
    pad(now.getUTCHours()),
    pad(now.getUTCMinutes()),
    pad(now.getUTCSeconds()),
    pad(now.getUTCMilliseconds(), 3)
  ].join('');
  return `${prefix}_${stamp}_${randomHex(4)}`;
}

/** Generate kode toko mudah dibaca tanpa huruf/angka ambigu (O/0, I/1) */
export function generateKodeToko(prefix = 'TB'): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const buf = new Uint8Array(6);
  crypto.getRandomValues(buf);
  let suffix = '';
  for (let i = 0; i < buf.length; i++) {
    suffix += chars[buf[i] % chars.length];
  }
  return `${prefix}-${suffix}`;
}
