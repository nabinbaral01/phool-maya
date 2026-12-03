/**
 * Photo storage, kept in the shop's own Postgres database.
 *
 * Photos used to live in Vercel Blob. Every download from there counted
 * against a small free allowance, and full-size phone photos used it up. Now
 * the admin panel shrinks each photo before upload (about 300 KB, plus a
 * ~40 KB copy for product cards), the bytes are stored in the `media` table,
 * and `/media/<name>` serves them with a one-year cache header. The CDN in
 * front (Cloudflare or Vercel) answers almost every request from its cache,
 * so the database is read about once per photo per region.
 *
 * Works the same locally (PGlite), on Vercel and on Cloudflare, with no
 * storage service or extra account to set up.
 */
import { createHash } from 'node:crypto';
import { get, run } from './sql.js';

// The `media` table is created with the rest of the schema (see db.js).
const ensureTable = async () => {};

const MEDIA_PREFIX = '/media/';

/**
 * @param {Buffer} buffer  raw file bytes, already validated as an image
 * @param {string} ext     file extension without the dot
 * @param {string} mime    content type
 * @param {object} [opts]
 * @param {string} [opts.smallOf]  store as the small (card-size) copy of this
 *   stored photo: `/media/<hash>.webp` gets `/media/<hash>-sm.webp`
 * @returns {Promise<{url: string, bytes: number}>}
 */
export async function saveUpload(buffer, ext, mime, { smallOf } = {}) {
  await ensureTable();
  let name;
  const parent = smallOf && mediaName(smallOf);
  // The small copy keeps the parent's extension so the shop can always find it
  // by name (abc.webp → abc-sm.webp); its real type is stored in `mime`.
  if (parent) name = parent.replace(/\.([a-z0-9]+)$/i, '-sm.$1');
  // Content-addressed: the same photo uploaded twice reuses one row.
  else name = createHash('sha256').update(buffer).digest('hex').slice(0, 20) + '.' + ext;

  await run(
    `INSERT INTO media(name, mime, bytes, data, created_at) VALUES(?,?,?,?,?)
     ON CONFLICT (name) DO UPDATE SET mime = EXCLUDED.mime, bytes = EXCLUDED.bytes, data = EXCLUDED.data`,
    [name, mime, buffer.length, Buffer.from(buffer).toString('base64'), new Date().toISOString()]
  );
  return { url: MEDIA_PREFIX + name, bytes: buffer.length };
}

/** `/media/abc.webp` → `abc.webp`; null for anything else. */
function mediaName(url) {
  const s = String(url || '');
  if (!s.startsWith(MEDIA_PREFIX)) return null;
  const name = s.slice(MEDIA_PREFIX.length);
  return /^[a-z0-9-]+\.[a-z0-9]+$/i.test(name) ? name : null;
}

/** One stored photo, ready to send; null when it does not exist. */
export async function readUpload(name) {
  if (!/^[a-z0-9-]+\.[a-z0-9]+$/i.test(name)) return null;
  await ensureTable();
  const row = await get('SELECT mime, data FROM media WHERE name = ?', [name]);
  return row ? { mime: row.mime, body: Buffer.from(row.data, 'base64') } : null;
}

/** Remove a stored photo and its small copy. Never throws: deletion is best effort. */
export async function deleteUpload(url) {
  const name = mediaName(url);
  if (!name) return false;
  try {
    await ensureTable();
    const small = name.replace(/\.[a-z0-9]+$/i, '') + '-sm.';
    await run('DELETE FROM media WHERE name = ? OR name LIKE ?', [name, small + '%']);
    return true;
  } catch {
    return false;
  }
}

/** True for a photo this shop stored itself (now or in the older Blob/disk stores). */
export function isOwnUpload(url) {
  const s = String(url || '');
  return Boolean(mediaName(s)) || s.startsWith('/uploads/') ||
    /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i.test(s);
}
