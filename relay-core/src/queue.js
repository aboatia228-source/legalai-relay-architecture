/**
 * طابور المستندات: دالة نقية بترجع حالة جديدة، ما بتمسحش ولا بتعدّل اللي جاي.
 *
 * كل الانتقالات هنا، والشاشة بتقرا الحالة بس. عشان الاختبار يقدر يثبت إن
 * الطابور بيعيش بعد إعادة التشغيل، الحالة كلها JSON عادي بيتحفظ زي ما هو.
 */
import { retryDelayFor } from './types.js';

/** @typedef {import('./types.js').DocRecord} DocRecord */

/** @param {DocRecord} record */
export function isPending(record) {
  return record.state === 'waiting' || record.state === 'uploading' || record.state === 'failed';
}

/** @param {DocRecord[]} records */
export function pendingCount(records) {
  return records.filter(isPending).length;
}

/** الملفات اللي دورها الآن: waiting أو failed وحان وقتها. */
export function dueRecords(records, now = Date.now()) {
  return records.filter(
    (record) => (record.state === 'waiting' || record.state === 'failed') && (record.nextAttemptAt || 0) <= now
  );
}

/**
 * إضافة مستند للطابور. المعرّف لازم يكون فريد: نفس المعرّف بيتضاف مرة واحدة.
 * @param {DocRecord[]} records
 * @param {DocRecord} record
 */
export function enqueue(records, record) {
  if (records.some((item) => item.id === record.id)) return records.slice();
  return [...records, { ...record, state: record.state || 'waiting', attempts: record.attempts || 0 }];
}

/** @param {DocRecord[]} records */
export function markUploading(records, id, now = Date.now()) {
  return records.map((record) =>
    record.id === id ? { ...record, state: /** @type {any} */ ('uploading'), updatedAt: now } : record
  );
}

/** @param {DocRecord[]} records */
export function markDone(records, id, now = Date.now()) {
  return records.map((record) =>
    record.id === id
      ? { ...record, state: /** @type {any} */ ('done'), attempts: record.attempts + 1, nextAttemptAt: 0, lastError: '', updatedAt: now }
      : record
  );
}

/**
 * فشل محاولة: المحاولات بتزيد، والموعد الجاي بيتأجل بسياسة إعادة المحاولة.
 * الملف بيفضل في الطابور — الفشل مش سبب يضيع شغل المحامي.
 * @param {DocRecord[]} records
 */
export function markFailed(records, id, error, now = Date.now()) {
  return records.map((record) => {
    if (record.id !== id) return record;
    const attempts = record.attempts + 1;
    return {
      ...record,
      state: /** @type {any} */ ('failed'),
      attempts,
      nextAttemptAt: now + retryDelayFor(attempts),
      lastError: String(error || 'فشل غير معروف').slice(0, 300),
      updatedAt: now,
    };
  });
}

/**
 * استرجاع الطابور بعد إعادة تشغيل: بنقرا اللي اتخزن وبنرجع الملفات اللي كانت
 * بتترفع لحالة «مستني» — لأن العملية قفلت في نص الرفع، ومفيش دليل إنها وصلت.
 * @param {string} json
 * @returns {DocRecord[]}
 */
export function restoreQueue(json) {
  if (!json) return [];
  let parsed;
  try {
    parsed = JSON.parse(json);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((record) => record && typeof record === 'object' && record.id && record.fileName)
    .map((record) => ({
      ...record,
      state: record.state === 'uploading' ? 'waiting' : record.state,
      attempts: Number(record.attempts || 0),
      nextAttemptAt: Number(record.nextAttemptAt || 0),
    }));
}

/** @param {DocRecord[]} records */
export function serializeQueue(records) {
  return JSON.stringify(records);
}
