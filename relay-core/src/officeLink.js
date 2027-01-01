/**
 * وصلة تليفون المدير العام بالمكتب: الحالة اللي بتعيش بين مزامنة والتانية.
 *
 * القاعدة اللي الكود ده بيحرسها: تليفون المدير العام مستودع كامل (مرآة)،
 * والمكتب هو اللي بيدمج. عشان كده:
 *  - كل تغيير محلي (من المدير العام أو من محامي رفع عليه) بيدخل طابور
 *    pendingOffice برقم دور (seq) وبيفضل فيه لحد ما المكتب يأكّده.
 *  - السحب من المكتب ما بيمسحش تغيير لسه في الطابور: السجل اللي عندنا لسه
 *    متأكدش، فنسخته عندنا هي اللي بتفضل على الشاشة لحد ما يتأكد.
 *  - الفشل مش بيضيّع شغل: الطابور JSON بيتحفظ زي ما هو، والاسترجاع بعد
 *    إعادة التشغيل بيرجّعه بنفس الترتيب.
 *
 * كل الدوال هنا نقية: بتاخد حالة وبترجّع حالة جديدة، ما بتعدّلش اللي جاي.
 */

/** @typedef {'clients'|'cases'|'sessions'|'documents'|'executions'|'borrowings'|'notes'|'reviewCases'|'experts'|'financeTransactions'|string} Collection */

/**
 * @typedef {Object} PendingChange
 * @property {number} seq            رقم الدور: ترتيب الوصول، وهو اللي بيتدفع بيه
 * @property {Collection} collection
 * @property {string} id
 * @property {any} record
 * @property {string} originDeviceId الجهاز اللي عمل التعديل أصلًا (مش المدير العام بالضرورة)
 * @property {number} at
 */

/**
 * @typedef {Object} LinkState
 * @property {string} officeCursor   آخر كيرسور من المكتب
 * @property {number} nextSeq
 * @property {PendingChange[]} pendingOffice
 * @property {number} lastOfficeSyncAt
 * @property {string} lastError
 */

/** @returns {LinkState} */
export function createLinkState() {
  return { officeCursor: '', nextSeq: 1, pendingOffice: [], lastOfficeSyncAt: 0, lastError: '' };
}

const keyOf = (collection, id) => `${collection}:${id}`;

/**
 * إضافة تغيير للطابور. لو نفس السجل مستني بالفعل، بنحدّث محتواه ونسيب دوره
 * الأصلي — الترتيب بيفضل ترتيب أول وصول، والمحتوى بيبقى الأحدث.
 *
 * @param {LinkState} state
 * @param {{collection: Collection, record: any, originDeviceId?: string, now?: number}} input
 * @returns {LinkState}
 */
export function queueChange(state, { collection, record, originDeviceId = '', now = Date.now() }) {
  const id = String(record?.id || '');
  if (!collection || !id) return state;
  const pending = state.pendingOffice.slice();
  const existing = pending.findIndex((item) => item.collection === collection && item.id === id);
  if (existing >= 0) {
    pending[existing] = { ...pending[existing], record, originDeviceId: originDeviceId || pending[existing].originDeviceId, at: now };
    return { ...state, pendingOffice: pending };
  }
  const entry = { seq: state.nextSeq, collection, id, record, originDeviceId, at: now };
  return { ...state, nextSeq: state.nextSeq + 1, pendingOffice: [...pending, entry] };
}

/**
 * محامي رفع تعديل والمكتب غايب: نفس مسار التغيير المحلي بالظبط، بس بنسجّل
 * إن صاحبه جهاز المحامي — الأثر لازم يفضل صح عند المكتب.
 * @param {LinkState} state
 * @param {{collection: Collection, record: any, originDeviceId: string, now?: number}} input
 */
export function acceptLawyerUpload(state, { collection, record, originDeviceId, now = Date.now() }) {
  return queueChange(state, { collection, record, originDeviceId, now });
}

/** @param {LinkState} state */
export function pendingCount(state) {
  return state.pendingOffice.length;
}

/**
 * الدفعة الجاية بالترتيب. مفيش قفز: اللي دخل الأول بيدفع الأول.
 * @param {LinkState} state
 * @param {number} limit
 */
export function nextBatch(state, limit = 200) {
  return state.pendingOffice.slice(0, Math.max(1, limit));
}

/**
 * المكتب ردّ على دفعة: اللي اتأكد بيخرج من الطابور، والتعارضات بترجع للشاشة
 * بسببها وبنسيب نسختنا المحلية زي ما هي (المدير العام بيكسب محليًا لحد ما
 * قاعدة المكتب تتغيّر).
 *
 * @param {LinkState} state
 * @param {{ackedSeqs: number[], conflicts?: {collection?: string, id?: string, reason?: string}[], now?: number}} input
 * @returns {{state: LinkState, conflicts: {collection: string, id: string, reason: string}[]}}
 */
export function applyOfficeAck(state, { ackedSeqs, conflicts = [], now = Date.now() }) {
  const acked = new Set(ackedSeqs.map(Number));
  const pendingOffice = state.pendingOffice.filter((item) => !acked.has(item.seq));
  const conflictList = conflicts.map((item) => ({
    collection: String(item?.collection || ''),
    id: String(item?.id || ''),
    reason: String(item?.reason || 'conflict'),
  }));
  return {
    state: { ...state, pendingOffice, lastOfficeSyncAt: now, lastError: '' },
    conflicts: conflictList,
  };
}

/**
 * تطبيق اللي جاي من المكتب على المرآة. أي سجل لسه في طابورنا بيتخطّى: نسخته
 * عندنا هي الأحدث من وجهة نظرنا، والمكتب لسه ما أكّدش نسختنا.
 *
 * @param {LinkState} state
 * @param {{records?: any[], collections?: Record<string, any[]>, cursor?: string}} input
 * @returns {{state: LinkState, apply: {collection: string, record: any}[], skipped: number}}
 */
export function applyOfficeDelta(state, { records = [], collections = {}, cursor = '' }) {
  const pendingKeys = new Set(state.pendingOffice.map((item) => keyOf(item.collection, item.id)));
  const incoming = [];
  for (const [collection, list] of Object.entries(collections || {})) {
    if (!Array.isArray(list)) continue;
    for (const record of list) incoming.push({ collection, record });
  }
  for (const record of records || []) {
    const collection = String(record?.collection || '');
    if (collection) incoming.push({ collection, record: record?.record ?? record });
  }
  const apply = [];
  let skipped = 0;
  for (const item of incoming) {
    const id = String(item.record?.id || '');
    if (!item.collection || !id) continue;
    if (pendingKeys.has(keyOf(item.collection, id))) {
      skipped += 1;
      continue;
    }
    apply.push(item);
  }
  return { state: { ...state, officeCursor: String(cursor || state.officeCursor) }, apply, skipped };
}

/**
 * فشل الاتصال بالمكتب: الحالة زي ما هي، وبنكتب السبب بس عشان الشاشة تقوله.
 * @param {LinkState} state
 * @param {string} error
 */
export function markOfficeError(state, error) {
  return { ...state, lastError: String(error || 'OFFICE_UNREACHABLE').slice(0, 300) };
}

/** @param {LinkState} state */
export function serializeLinkState(state) {
  return JSON.stringify({
    officeCursor: state.officeCursor,
    nextSeq: state.nextSeq,
    pendingOffice: state.pendingOffice,
    lastOfficeSyncAt: state.lastOfficeSyncAt,
  });
}

/**
 * استرجاع بعد إعادة تشغيل التليفون: الطابور بيرجع كامل وبنفس الترتيب. أي
 * حاجة مش مفهومة بتترمي بدل ما توقف التشغيل.
 * @param {string} json
 * @returns {LinkState}
 */
export function restoreLinkState(json) {
  const base = createLinkState();
  try {
    const parsed = JSON.parse(String(json || ''));
    if (!parsed || typeof parsed !== 'object') return base;
    const pendingOffice = Array.isArray(parsed.pendingOffice)
      ? parsed.pendingOffice.filter((item) => item && item.collection && item.id && item.record)
      : [];
    const maxSeq = pendingOffice.reduce((max, item) => Math.max(max, Number(item.seq) || 0), 0);
    return {
      officeCursor: String(parsed.officeCursor || ''),
      nextSeq: Math.max(Number(parsed.nextSeq) || 1, maxSeq + 1),
      pendingOffice,
      lastOfficeSyncAt: Number(parsed.lastOfficeSyncAt) || 0,
      lastError: '',
    };
  } catch {
    return base;
  }
}
