/**
 * Cloudflare Workers entry point.
 *
 * Static files in public/ are served by Cloudflare directly (see
 * wrangler.jsonc); everything else arrives here. The app is written against
 * Node's req/res, so this file turns a Fetch API Request into a small
 * req/res pair, runs the same `handleRequest` used locally and on Vercel, and
 * turns the result back into a Response.
 *
 * It also stands in for a CDN cache: Cloudflare does not cache a Worker's
 * replies by itself, so public GET replies that ask for it (an `s-maxage` in
 * Cache-Control: catalogue, settings, rates, photos) are kept in the
 * data centre's cache and answered from there next time.
 */
import { Buffer } from 'node:buffer';
import { handleRequest } from './app.js';

/** Only these public paths are ever cached; admin and checkout never are. */
const CACHEABLE = /^\/(api\/shop\/|api\/products|media\/|img\/bouquet\.svg)/;

class NodeLikeResponse {
  constructor() {
    this.statusCode = 200;
    this.headers = new Headers();
    this.headersSent = false;
    this.chunks = [];
    this.finished = new Promise((resolve) => { this.resolve = resolve; });
  }
  setHeader(name, value) {
    this.headers.delete(name);
    for (const v of [].concat(value)) this.headers.append(name, String(v));
  }
  getHeader(name) { return this.headers.get(name); }
  removeHeader(name) { this.headers.delete(name); }
  writeHead(status, headers = {}) {
    this.statusCode = status;
    for (const [k, v] of Object.entries(headers)) {
      // Workers computes the length itself and rejects a mismatched one.
      if (k.toLowerCase() === 'content-length') continue;
      this.setHeader(k, v);
    }
    this.headersSent = true;
    return this;
  }
  write(chunk) {
    if (chunk != null) this.chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : Buffer.from(chunk));
    return true;
  }
  end(chunk) {
    this.write(chunk);
    this.headersSent = true;
    this.resolve();
  }
  on() { return this; } // 'finish' listeners (request logging) are not needed here
}

async function toNodeRequest(request) {
  const url = new URL(request.url);
  const body = request.method === 'GET' || request.method === 'HEAD'
    ? null : Buffer.from(await request.arrayBuffer());
  const headers = {};
  request.headers.forEach((v, k) => { headers[k.toLowerCase()] = v; });
  headers['x-forwarded-proto'] ??= url.protocol.replace(':', '');
  headers.host ??= url.host;
  return {
    method: request.method,
    url: url.pathname + url.search,
    headers,
    socket: { remoteAddress: headers['cf-connecting-ip'] || '', encrypted: url.protocol === 'https:' },
    async *[Symbol.asyncIterator]() { if (body?.length) yield body; }
  };
}

async function runApp(request) {
  const req = await toNodeRequest(request);
  const res = new NodeLikeResponse();
  await handleRequest(req, res);
  await res.finished;
  const noBody = request.method === 'HEAD' || res.statusCode === 204 || res.statusCode === 304;
  return new Response(noBody ? null : Buffer.concat(res.chunks), {
    status: res.statusCode,
    headers: res.headers
  });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const cacheable = request.method === 'GET' && CACHEABLE.test(url.pathname);

    if (cacheable) {
      const hit = await caches.default.match(request);
      if (hit) return hit;
    }

    const response = await runApp(request);

    if (cacheable && response.status === 200 &&
        /s-maxage=\d+/.test(response.headers.get('Cache-Control') || '') &&
        !response.headers.has('Set-Cookie')) {
      ctx.waitUntil(caches.default.put(request, response.clone()));
    }
    return response;
  }
};
