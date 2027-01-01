/**
 * دورة واحدة بين تليفون المدير العام والمكتب: دفع اللي مستني، وبعدها سحب
 * الجديد. الدورة بتتمسك بالكامل — أي فشل بيرجع في النتيجة، والحالة بتفضل
 * سليمة عشان المحاولة الجاية تكمّل من نفس المكان.
 *
 * الترتيب مقصود: الدفع الأول. لو سحبنا الأول وبعدين دفعنا، التغيير اللي عندنا
 * كان ممكن يتغطى بنسخة المكتب قبل ما نوصلها.
 */
import { applyOfficeAck, applyOfficeDelta, markOfficeError, nextBatch } from './officeLink.js';

/** @param {any} data */
function collectionsOf(data) {
  /** @type {Record<string, any[]>} */
  const out = {};
  for (const [key, value] of Object.entries(data || {})) {
    if (Array.isArray(value)) out[key] = value;
  }
  return out;
}

/**
 * اللي اتدفع بيتأكد كله — التسليم حصل — ما عدا اللي المكتب رفضه رفضًا صريحًا
 * (rejected): ده ما اتخزنش عنده، فبيفضل في الطابور ويعيد المحاولة.
 *
 * التعارض (conflict) مختلف: المكتب خزّن نسخة تانية، فالتسليم حصل، والسجل بيخرج
 * من الطابور وبيظهر في conflicts عشان الشاشة تقوله. لو سبناه في الطابور كان
 * هيتبعت كل دورة من غير سبب، ومع قاعدة «المدير العام بيكسب» عند المكتب
 * التعارض ده أصلًا مش هيحصل لتعديلات المدير العام.
 *
 * @param {{seq: number, collection: string, id: string}[]} batch
 * @param {any} data
 */
export function ackedSeqsFrom(batch, data) {
  const rejected = new Set();
  if (Array.isArray(data?.rejected)) {
    for (const item of data.rejected) {
      const collection = String(item?.collection || '');
      const id = String(item?.id || item?.recordId || '');
      if (collection && id) rejected.add(`${collection}:${id}`);
    }
  }
  return batch.filter((item) => !rejected.has(`${item.collection}:${item.id}`)).map((item) => item.seq);
}

/**
 * @param {{state: import('./officeLink.js').LinkState, client: {push: Function, pull: Function}, limit?: number, now?: number}} input
 */
export async function runOfficeCycle({ state, client, limit = 200, now = Date.now() }) {
  let next = state;
  let conflicts = [];
  let pushed = 0;
  let error = null;

  const batch = nextBatch(next, limit);
  if (batch.length) {
    const sent = await client.push(batch.map(({ collection, record }) => ({ collection, record })));
    if (!sent.ok) {
      return { state: markOfficeError(next, sent.code), pushed: 0, conflicts: [], apply: [], skipped: 0, error: sent };
    }
    const ack = applyOfficeAck(next, { ackedSeqs: ackedSeqsFrom(batch, sent.data), conflicts: sent.data?.conflicts || [], now });
    next = ack.state;
    conflicts = ack.conflicts;
    pushed = ackedSeqsFrom(batch, sent.data).length;
  }

  const pulled = await client.pull(next.officeCursor);
  if (!pulled.ok) {
    return { state: markOfficeError(next, pulled.code), pushed, conflicts, apply: [], skipped: 0, error: pulled };
  }
  const delta = applyOfficeDelta(next, { collections: collectionsOf(pulled.data), cursor: pulled.cursor });
  return { state: delta.state, pushed, conflicts, apply: delta.apply, skipped: delta.skipped, error: null };
}
