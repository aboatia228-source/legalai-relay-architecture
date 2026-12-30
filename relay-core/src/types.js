/**
 * أنواع المستندات وقواعد الحالة. المصدر الوحيد للحقيقة في الطابور.
 *
 * الملف ده JS بـJSDoc مش TypeScript عن قصد: الطبقة دي لازم تشتغل زي ما هي في
 * تطبيق كاباسيتور وفي المشروع الرئيسي من غير خطوة بناء.
 */

/** @typedef {'lawsuit'|'poa'|'notice'|'contract'|'judgment'|'memo'|'other'} DocumentType */

/** @type {Record<DocumentType, string>} */
export const DOCUMENT_TYPE_LABELS = {
  lawsuit: 'عريضة الدعوى',
  poa: 'توكيل',
  notice: 'إعلان',
  contract: 'عقد',
  judgment: 'حكم',
  memo: 'مذكرة',
  other: 'مستند آخر',
};

/** @type {DocumentType[]} */
export const DOCUMENT_TYPES = Object.keys(DOCUMENT_TYPE_LABELS);

/**
 * حالة الملف في الطابور.
 * waiting: مستني دوره · uploading: بيترفع دلوقتي · done: وصل · failed: فشل ومستني إعادة
 * @typedef {'waiting'|'uploading'|'done'|'failed'} DocState
 */

/**
 * @typedef {Object} DocRecord
 * @property {string} id
 * @property {DocumentType} type
 * @property {string} caseNo
 * @property {string} [client]
 * @property {string} fileName
 * @property {number} sizeBytes
 * @property {string} sha256
 * @property {DocState} state
 * @property {number} attempts
 * @property {number} nextAttemptAt  وقت المحاولة الجاية (ms). 0 = حالًا
 * @property {number} createdAt
 * @property {number} updatedAt
 * @property {string} [lastError]
 */

/** سياسة إعادة المحاولة: ٥ ثواني، ٣٠، دقيقتين، ١٠ دقايق، ساعة — وبعدها ساعة كل مرة. */
export const RETRY_DELAYS_MS = [5_000, 30_000, 120_000, 600_000, 3_600_000];

/** @param {number} attempts */
export function retryDelayFor(attempts) {
  const index = Math.min(Math.max(attempts, 1) - 1, RETRY_DELAYS_MS.length - 1);
  return RETRY_DELAYS_MS[index];
}
