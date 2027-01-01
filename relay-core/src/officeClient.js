/**
 * عميل المكتب: السحب والدفع على نفس العقد اللي المكتب بيتكلمه فعلًا.
 *
 * مش بروتوكول جديد: GET /api/sync?since=<cursor> للسحب، وPOST /api/sync للدفع،
 * بنفس الهيدرز اللي تطبيق المكتب بيبعتها (x-legalai-device-id وx-device-id
 * وAuthorization: Bearer) وبنفس شكل الجسم (مجموعات مسطّحة + deletedIds).
 * ده اللي بيخلي تليفون المدير العام والمكتب مستودعين لبعض.
 *
 * كل نداء بيتمسك: أي فشل بيرجع كائن فيه ok:false وكود مسمّى، مش استثناء يطير.
 */

export const OFFICE_UNREACHABLE = 'OFFICE_UNREACHABLE';
export const OFFICE_REFUSED = 'OFFICE_REFUSED';
export const OFFICE_BAD_RESPONSE = 'OFFICE_BAD_RESPONSE';

/** @param {{deviceId: string, token: string, channel?: string}} identity */
export function officeHeaders({ deviceId, token, channel }) {
  /** @type {Record<string, string>} */
  const headers = { 'Content-Type': 'application/json' };
  if (deviceId) {
    headers['x-legalai-device-id'] = deviceId;
    headers['x-device-id'] = deviceId;
  }
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (channel) headers['x-legalai-channel'] = channel;
  return headers;
}

/**
 * الدفعة (اللي جاية من nextBatch) بتتحوّل لشكل المكتب: مجموعات مسطّحة.
 * @param {{collection: string, record: any}[]} batch
 * @param {{deletedIds?: Record<string, string>, updatedAt?: string}} [extra]
 */
export function batchToPayload(batch, { deletedIds = {}, updatedAt } = {}) {
  /** @type {Record<string, any[]>} */
  const payload = {};
  for (const item of batch) {
    if (!item?.collection || !item?.record) continue;
    if (!payload[item.collection]) payload[item.collection] = [];
    payload[item.collection].push(item.record);
  }
  payload.deletedIds = deletedIds;
  payload.updated_at = updatedAt || new Date().toISOString();
  return payload;
}

/**
 * @param {{baseUrl: string, deviceId: string, token: string, channel?: string, fetchImpl?: Function, timeoutMs?: number}} config
 */
export function createOfficeClient({ baseUrl, deviceId, token, channel = '', fetchImpl, timeoutMs = 30000 }) {
  const doFetch = fetchImpl || globalThis.fetch;
  const base = String(baseUrl || '').replace(/\/+$/, '');
  const headers = officeHeaders({ deviceId, token, channel });

  /**
   * سحب: بيرجّع {ok:true, data, cursor} أو {ok:false, code, message}
   * @param {string} cursor
   */
  async function pull(cursor = '') {
    if (!base || typeof doFetch !== 'function') return { ok: false, code: OFFICE_UNREACHABLE, message: 'مفيش عنوان للمكتب.' };
    const url = `${base}/api/sync${cursor ? `?since=${encodeURIComponent(cursor)}` : ''}`;
    let response;
    try {
      response = await doFetch(url, { method: 'GET', headers, signal: AbortSignal.timeout(timeoutMs) });
    } catch (error) {
      return { ok: false, code: OFFICE_UNREACHABLE, message: String(error?.message || error || '') };
    }
    return readResponse(response, 'pull');
  }

  /**
   * دفع دفعة واحدة. المكتب بيرجّع applied/rejected/conflicts — بنقراها بمرونة
   * لأن الشكل بيختلف شوية بين مسار ومسار.
   * @param {{collection: string, record: any}[]} batch
   * @param {{deletedIds?: Record<string, string>}} [extra]
   */
  async function push(batch, extra = {}) {
    if (!base || typeof doFetch !== 'function') return { ok: false, code: OFFICE_UNREACHABLE, message: 'مفيش عنوان للمكتب.' };
    const body = JSON.stringify(batchToPayload(batch, extra));
    let response;
    try {
      response = await doFetch(`${base}/api/sync`, { method: 'POST', headers, body, signal: AbortSignal.timeout(timeoutMs) });
    } catch (error) {
      return { ok: false, code: OFFICE_UNREACHABLE, message: String(error?.message || error || '') };
    }
    return readResponse(response, 'push');
  }

  /** @param {Response} response */
  async function readResponse(response, kind) {
    const status = Number(response?.status || 0);
    let json = null;
    try {
      json = await response.json();
    } catch {
      json = null;
    }
    if (!response || !response.ok) {
      return {
        ok: false,
        code: status === 0 ? OFFICE_UNREACHABLE : OFFICE_REFUSED,
        status,
        error: String(json?.error || ''),
        message: String(json?.message || json?.error || `HTTP ${status}`),
      };
    }
    if (!json || typeof json !== 'object') {
      return { ok: false, code: OFFICE_BAD_RESPONSE, status, message: 'رد المكتب مش JSON مفهوم.' };
    }
    const data = json.data && typeof json.data === 'object' ? json.data : json;
    const cursor = String(json.cursor || data.cursor || response.headers?.get?.('x-legalai-cursor') || '');
    return { ok: true, status, kind, data, cursor, raw: json };
  }

  return { pull, push };
}
