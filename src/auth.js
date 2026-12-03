/**
 * Authentication — scrypt password hashing and server-side sessions.
 * Deliberately dependency-free: everything here comes from node:crypto.
 */
import { randomBytes, scryptSync, pbkdf2Sync, timingSafeEqual, createHash } from 'node:crypto';

/*
 * Passwords are stored as PBKDF2-SHA256. Cloudflare's free plan gives each
 * request about 10 ms of CPU, and the older scrypt setting took ~50 ms, so
 * logins could be cut off there. Hashes in the old scrypt format still verify
 * and are re-saved in the new format at the next successful login
 * (see `needsRehash`), so nobody has to reset a password.
 */
const PBKDF2_ITERATIONS = 20000;
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };
export const SESSION_COOKIE = 'fb_admin';
const SESSION_DAYS = 14;

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const key = pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, 32, 'sha256').toString('hex');
  return { hash: `pbkdf2$${PBKDF2_ITERATIONS}$${salt}$${key}` };
}

const same = (a, b) => a.length === b.length && timingSafeEqual(a, b);

export function verifyPassword(password, stored) {
  try {
    const parts = String(stored).split('$');
    if (parts[0] === 'pbkdf2') {
      const [, iter, salt, key] = parts;
      const expected = Buffer.from(key, 'hex');
      return same(pbkdf2Sync(password, salt, Number(iter), expected.length, 'sha256'), expected);
    }
    if (parts[0] === 'scrypt') {
      const [, salt, key] = parts;
      return same(scryptSync(password, salt, SCRYPT.keylen, SCRYPT), Buffer.from(key, 'hex'));
    }
    return false;
  } catch {
    return false;
  }
}

/** True for a hash in an older format that should be replaced after login. */
export const needsRehash = (stored) =>
  !String(stored).startsWith(`pbkdf2$${PBKDF2_ITERATIONS}$`);

export const newSessionId = () => randomBytes(32).toString('hex');

export function sessionExpiry() {
  return new Date(Date.now() + SESSION_DAYS * 864e5).toISOString();
}

export function parseCookies(header = '') {
  const out = {};
  for (const part of String(header).split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export function serializeCookie(name, value, { maxAge, httpOnly = true, sameSite = 'Lax', path = '/' } = {}) {
  let c = `${name}=${encodeURIComponent(value)}; Path=${path}; SameSite=${sameSite}`;
  if (httpOnly) c += '; HttpOnly';
  if (typeof maxAge === 'number') c += `; Max-Age=${maxAge}`;
  if (process.env.SECURE_COOKIES === '1') c += '; Secure';
  return c;
}

export const SESSION_MAX_AGE = SESSION_DAYS * 86400;

/** Stable, non-identifying visitor key for storefront analytics. */
export function visitorKey(ip, userAgent) {
  return createHash('sha256')
    .update(`${ip || ''}|${userAgent || ''}|flowerbutik`)
    .digest('hex')
    .slice(0, 24);
}
