/**
 * توكن الربط: المكتب/تليفون الرئيس بيدّي المحامي توكن، والمحامي بيقدمه في كل طلب.
 *
 * التوكن فيه المعرّف والصلاحية والوقت، والتوقيع HMAC بمفتاح سري عند صاحب
 * التليفون. المقارنة بوقت ثابت، والمنتهي بيترفض بكود مسمّى.
 */
import crypto from 'node:crypto';

export const TOKEN_INVALID = 'PAIR_TOKEN_INVALID';
export const TOKEN_EXPIRED = 'PAIR_TOKEN_EXPIRED';

const b64url = (buffer) => Buffer.from(buffer).toString('base64url');

/** @param {{deviceId: string, role: string, expiresAt: number}} claims */
export function signToken(claims, secret) {
  const payload = b64url(JSON.stringify({ ...claims, v: 1 }));
  const signature = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `lai1.${payload}.${signature}`;
}

/**
 * @param {string} token
 * @param {string} secret
 * @param {number} now
 * @returns {{ok: true, deviceId: string, role: string} | {ok: false, code: string}}
 */
export function verifyToken(token, secret, now = Date.now()) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3 || parts[0] !== 'lai1') return { ok: false, code: TOKEN_INVALID };
  const [, payload, signature] = parts;
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return { ok: false, code: TOKEN_INVALID };
  let claims;
  try {
    claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return { ok: false, code: TOKEN_INVALID };
  }
  if (!claims || typeof claims.deviceId !== 'string' || typeof claims.role !== 'string') {
    return { ok: false, code: TOKEN_INVALID };
  }
  if (Number(claims.expiresAt || 0) <= now) return { ok: false, code: TOKEN_EXPIRED };
  return { ok: true, deviceId: claims.deviceId, role: claims.role };
}

/** التوكن من هيدر Authorization: Bearer ... */
export function bearerOf(headers) {
  const raw = String(headers?.authorization || headers?.Authorization || '');
  const match = /^Bearer\s+(.+)$/i.exec(raw.trim());
  return match ? match[1].trim() : '';
}
