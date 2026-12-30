/**
 * اسم المستند: ملف واحد لكل مستند، اسمه بيقول نوعه وقضيته ووقته.
 *
 * الاسم ASCII (مفيش عربي في اسم الملف) عشان يعدي على أي نظام ملفات وأي مشاركة،
 * والاسم العربي للنوع محفوظ في السجل نفسه. الاسم نفسه في التلاتة: طابور
 * المحامي، مرآة تليفون الرئيس، وأصل المكتب.
 */
import { DOCUMENT_TYPE_LABELS, DOCUMENT_TYPES } from './types.js';

const pad = (n, width = 2) => String(n).padStart(width, '0');

/** @param {Date} date */
export function stampOf(date) {
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}` +
    `-${pad(date.getHours())}${pad(date.getMinutes())}`
  );
}

/** معرّف قصير: ٨ حروف/أرقام من عشوائي آمن لو موجود. */
export function shortId(random = Math.random) {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  for (let i = 0; i < 8; i += 1) out += alphabet[Math.floor(random() * alphabet.length)] || 'x';
  return out;
}

/**
 * @param {{type: string, caseNo?: string, at?: Date, id?: string}} input
 * @returns {string}
 */
export function documentFileName({ type, caseNo, at = new Date(), id }) {
  const safeType = DOCUMENT_TYPES.includes(/** @type {any} */ (type)) ? type : 'other';
  // رقم القضية بيدخل الاسم، فبنتشال منه أي حاجة مش آمنة في اسم ملف.
  const safeCase = String(caseNo || 'no-case').replace(/[^0-9A-Za-z\u0600-\u06FF_-]+/g, '-').slice(0, 40) || 'no-case';
  const short = String(id || shortId()).replace(/[^0-9a-z]/gi, '').slice(0, 8) || shortId();
  return `${safeType}__${safeCase}__${stampOf(at)}__${short}.pdf`;
}

/** النوع من اسم الملف — للتحقق إن الاسم مطابق للسجل. */
export function typeFromFileName(fileName) {
  const head = String(fileName || '').split('__')[0];
  return DOCUMENT_TYPES.includes(/** @type {any} */ (head)) ? head : null;
}

/** الاسم العربي للنوع، للعرض. */
export function labelOf(type) {
  return DOCUMENT_TYPE_LABELS[type] || DOCUMENT_TYPE_LABELS.other;
}
