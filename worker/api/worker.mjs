import { lesson } from './notebook.mjs';

const PROFILE = 'family';
const SESSION_SECONDS = 12 * 60 * 60;
const WINDOW_SECONDS = 10 * 60;
const MAX_REQUEST_BYTES = 1_000_000;
const textEncoder = new TextEncoder();

const problem = (status, code, userMessage) => ({ status, code, userMessage });
const forbidden = () => problem(403, 'ORIGIN_DENIED', 'このページからは接続できません。');
const locked = () => problem(401, 'AUTH_REQUIRED', 'もういちど ログインしてね。');
const invalid = () => problem(400, 'INVALID_DATA', '記録を読み取れませんでした。');
const limited = () => problem(429, 'TOO_MANY_ATTEMPTS', '少し時間をおいてから、もう一度お試しください。');

function response(data, status, origin, extra = {}) {
  const headers = {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Vary': 'Origin',
    ...extra
  };
  if (origin) headers['Access-Control-Allow-Origin'] = origin;
  return new Response(data === null ? null : JSON.stringify(data), { status, headers });
}

async function jsonBody(request, maxBytes = MAX_REQUEST_BYTES) {
  if (request.headers.get('Content-Type')?.split(';')[0].trim() !== 'application/json') throw invalid();
  if (!request.body || Number(request.headers.get('Content-Length')) > maxBytes) throw invalid();
  const reader = request.body.getReader();
  const parts = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) { await reader.cancel(); throw invalid(); }
      parts.push(value);
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const part of parts) { bytes.set(part, offset); offset += part.byteLength; }
    const json = JSON.parse(new TextDecoder('utf-8', { fatal:true }).decode(bytes));
    if (json === null || typeof json !== 'object' || Array.isArray(json)) throw invalid();
    return json;
  } catch { throw invalid(); }
  finally { reader.releaseLock(); }
}

const hex = bytes => Array.from(bytes, n => n.toString(16).padStart(2,'0')).join('');
async function digest(value) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', textEncoder.encode(value))));
}
async function authorize(request, db, now) {
  const authorization = request.headers.get('Authorization') || '';
  const match = /^Bearer ([a-f0-9]{64})$/.exec(authorization);
  if (!match) throw locked();
  const hash = await digest(match[1]);
  const session = await db.prepare('SELECT 1 FROM sessions WHERE token_hash = ? AND expires_at > ?')
    .bind(hash, now).first();
  if (!session) throw locked();
  return hash;
}

const countMissSQL = `INSERT INTO login_limits (bucket, misses, expires_at) VALUES (?, 1, ?)
  ON CONFLICT(bucket) DO UPDATE SET
    misses = CASE WHEN login_limits.expires_at <= ? THEN 1 ELSE login_limits.misses + 1 END,
    expires_at = CASE WHEN login_limits.expires_at <= ? THEN excluded.expires_at ELSE login_limits.expires_at END`;

async function login(request, env, now) {
  if (!/^\d{4}$/.test(env.FAMILY_PIN || '')) {
    throw problem(503, 'NOT_CONFIGURED', '保存先の準備ができていません。');
  }
  const { pin } = await jsonBody(request, 256);
  const ipKey = await digest('login:' + (request.headers.get('CF-Connecting-IP') || 'local'));
  const blocked = await env.DB.prepare(`SELECT 1 FROM login_limits WHERE expires_at > ?
      AND ((bucket = ? AND misses >= 5) OR (bucket = 'household' AND misses >= 35)) LIMIT 1`)
    .bind(now, ipKey).first();
  if (blocked) throw limited();
  const value = typeof pin === 'string' ? pin.normalize('NFKC') : '';
  if (value !== env.FAMILY_PIN) {
    await env.DB.batch([ipKey, 'household'].map(key =>
      env.DB.prepare(countMissSQL).bind(key, now + WINDOW_SECONDS, now, now)));
    throw problem(401, 'WRONG_PIN', 'あいことばが ちがうよ。もういちど いれてね。');
  }
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  const hash = await digest(token);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM login_limits WHERE expires_at <= ? OR bucket = ?').bind(now, ipKey),
    env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now),
    env.DB.prepare('INSERT INTO sessions(token_hash, expires_at) VALUES (?, ?)').bind(hash, now + SESSION_SECONDS)
  ]);
  return { token };
}

function validated(candidate) {
  let upgraded;
  try { upgraded = lesson.upgrade(candidate); }
  catch { throw invalid(); }
  if (!upgraded) throw invalid();
  return upgraded;
}
const getNotebook = db => db.prepare('SELECT notebook FROM households WHERE id = ?').bind(PROFILE).first();
const unpack = row => row ? JSON.parse(row.notebook) : null;
const missing = () => problem(404, 'NOT_INITIALIZED', '最初のログインを完了してください。');

async function route(request, env, path, now, send) {
  const method = request.method, db = env.DB;
  if (method === 'POST' && path === '/api/login') return send(await login(request, env, now));
  const hash = await authorize(request, db, now);
  if (method === 'POST' && path === '/api/logout') {
    await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(hash).run();
    return send({ ok:true });
  }
  if (method === 'POST' && path === '/api/open') {
    const existing = await getNotebook(db);
    if (existing) return send({ notebook:unpack(existing) });
    const { initial } = await jsonBody(request);
    if (initial === undefined) throw invalid();
    const seed = initial === null ? lesson.fresh() : validated(initial);
    // A fetched snapshot from another device is authoritative even when both
    // devices initialize at the same instant.
    await db.prepare('INSERT OR IGNORE INTO households(id, revision, notebook) VALUES (?, ?, ?)')
      .bind(PROFILE, seed.revision, JSON.stringify(seed)).run();
    return send({ notebook:unpack(await getNotebook(db)) });
  }
  if (method === 'GET' && path === '/api/notebook') {
    const current = await getNotebook(db);
    if (!current) throw missing();
    return send({ notebook:unpack(current) });
  }
  if (method === 'PUT' && path === '/api/notebook') {
    const { expectedRevision, notebook } = await jsonBody(request);
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0 || !Number.isSafeInteger(expectedRevision + 1)) throw invalid();
    const next = validated(notebook);
    next.revision = expectedRevision + 1;
    const result = await db.prepare('UPDATE households SET revision = ?, notebook = ? WHERE id = ? AND revision = ?')
      .bind(next.revision, JSON.stringify(next), PROFILE, expectedRevision).run();
    if (result.meta.changes === 1) return send({ notebook:next });
    const latest = await getNotebook(db);
    if (!latest) throw missing();
    return send({ code:'REVISION_CONFLICT', notebook:unpack(latest) }, 409);
  }
  throw problem(404, 'NOT_FOUND', 'ページが見つかりません。');
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) {
      if (env.ASSETS && (request.method === 'GET' || request.method === 'HEAD')) return env.ASSETS.fetch(request);
      return response({ code:'NOT_FOUND' }, 404);
    }
    const origin = request.headers.get('Origin');
    if (origin && origin !== url.origin && origin !== env.FRONTEND_ORIGIN) {
      const err = forbidden();
      return response({ code:err.code, userMessage:err.userMessage }, err.status);
    }
    const send = (data, status = 200, headers = {}) => response(data, status, origin, headers);
    if (request.method === 'OPTIONS') return send(null, 204, {
      'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Max-Age': '600'
    });
    try {
      return await route(request, env, url.pathname, Math.floor(Date.now()/1000), send);
    } catch (err) {
      if (err && Number.isInteger(err.status) && err.code && err.userMessage) {
        return send({ code:err.code, userMessage:err.userMessage },err.status, err.status === 429 ? { 'Retry-After':String(WINDOW_SECONDS) } : {});
      }
      return send({ code:'UNAVAILABLE',userMessage:'保存先に接続できませんでした。少し待ってもう一度お試しください。' },503);
    }
  }
};
