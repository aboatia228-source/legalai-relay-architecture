'use strict';
/**
 * استيراد نسخ البرنامج القديمة (JSON) لمخزن 0.0.1.
 *
 * صاحب المكتب عنده نسخ من النسخة القديمة على Drive، مش `.laip` ولا مخزن:
 *  - تصدير البرنامج القديم: `{ app: 'LegalAIPro', clients: [...], cases: [...] }`
 *  - نسخة المزامنة: `{ version: 'legalai-mesh-backup-v1', data: { cases: {...}, ... } }`
 *    والمجموعات فيها كائنات مفتاحها المعرّف مش مصفوفات.
 *
 * قواعد ثابتة:
 *  - الاستيراد **إضافة** مش استبدال: اللي موجود في المكتب بيفضل، والجديد بيتضاف.
 *  - الهوية والأجهزة والإعدادات **ما بتستوردش** من النسخة القديمة: النسخة دي من
 *    مكتب قديم، واستيراد جهازها أو حسابها بيرجّع ربط قديم للمكتب.
 *  - السجلات المعلّمة كمحذوفة ما بتستوردش.
 *  - بعد الكتابة بنقرا المخزن تاني ونعدّ: العدد لازم يساوي اللي كان + اللي اتضاف،
 *    وإلا بنرمي خطأ مسمّى. مفيش «تم» من غير عدّ.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const STORE_FILE = '.office_sync_db.json';
const MAX_BYTES = 512 * 1024 * 1024;

/** المجموعات اللي بتستورد، واسمها في كل شكل. */
const COLLECTIONS = [
  { store: 'clients', mesh: 'clients', exported: 'clients', label: 'الموكلين' },
  { store: 'cases', mesh: 'cases', exported: 'cases', label: 'القضايا' },
  { store: 'sessions', mesh: 'sessions', exported: 'sessions', label: 'الجلسات' },
  { store: 'documents', mesh: 'documents', exported: 'documents', label: 'المستندات' },
  { store: 'financeTransactions', mesh: 'finance_transactions', exported: 'financeTransactions', label: 'الحركات المالية' },
  { store: 'reviewCases', mesh: 'review_cases', exported: 'reviewCases', label: 'قيد الاطلاع' },
  { store: 'notes', mesh: 'notes', exported: 'notes', label: 'الملاحظات' },
  { store: 'audio_notes', mesh: 'audio_notes', exported: 'audioNotes', label: 'الملاحظات الصوتية' },
  { store: 'executions', mesh: 'executions', exported: 'executions', label: 'الإعلانات والتنفيذ' },
  { store: 'borrowings', mesh: 'borrowings', exported: 'borrowings', label: 'الأمانات' },
];

const isJsonRecord = (v) => v && typeof v === 'object' && !Array.isArray(v);

/** كائن مفتاحه المعرّف أو مصفوفة → مصفوفة سجلات. */
function toRecords(value, keyName) {
  if (Array.isArray(value)) {
    return value.filter(isJsonRecord).map((row) => (row.id ? row : { ...row, id: String(row[keyName] || '') }));
  }
  if (isJsonRecord(value)) {
    return Object.entries(value)
      .filter(([, row]) => isJsonRecord(row))
      .map(([key, row]) => (row.id ? row : { ...row, id: key }));
  }
  return [];
}

/** شكل الملف: تصدير البرنامج القديم ولا نسخة المزامنة. */
function detect(data) {
  if (!isJsonRecord(data)) throw new Error('الملف ده مش نسخة احتياطية: محتواه مش كائن JSON.');
  const meshData = isJsonRecord(data.data) ? data.data : null;
  if (String(data.version || '') === 'legalai-mesh-backup-v1' || (meshData && (isJsonRecord(meshData.cases) || Array.isArray(meshData.cases)))) {
    return { format: 'mesh', createdAt: String(data.createdAt || data.created_at || ''), body: meshData || {} };
  }
  if (data.app === 'LegalAIPro' || Array.isArray(data.clients) || Array.isArray(data.cases)) {
    return { format: 'exported', createdAt: String(data.exported_at || data.exportedAt || ''), body: data };
  }
  const keys = Object.keys(data).slice(0, 8).join(', ');
  throw new Error(`الملف ده مش نسخة من البرنامج: الشكل اللي جوّاه مش معروف (${keys}). مفيش حاجة اتلمست في المكتب.`);
}

function readArchive(archivePath) {
  if (!archivePath || !fs.existsSync(archivePath)) throw new Error('ملف النسخة مش موجود.');
  const size = fs.statSync(archivePath).size;
  if (size > MAX_BYTES) throw new Error(`الملف أكبر من الحد (${Math.round(size / 1048576)} م.ب).`);
  let data;
  try {
    data = JSON.parse(fs.readFileSync(archivePath, 'utf-8'));
  } catch (err) {
    throw new Error(`الملف مش JSON سليم: ${String((err && err.message) || err)}`);
  }
  return data;
}

/** اللي هيستورد من الملف، بعد التطبيع وطرح المحذوف. */
function planImport(data) {
  const found = detect(data);
  const plan = {};
  let skippedDeleted = 0;
  for (const item of COLLECTIONS) {
    const raw = found.body[found.format === 'mesh' ? item.mesh : item.exported];
    const rows = toRecords(raw, item.store);
    const live = rows.filter((row) => {
      const deleted = row.is_deleted === true || row.isDeleted === true;
      if (deleted) skippedDeleted += 1;
      return !deleted;
    });
    if (live.length > 0) plan[item.store] = live;
  }
  return { ...found, plan, skippedDeleted };
}

const isSealedStoreText = (raw) => String(raw || '').trimStart().startsWith('{"sealed"');

function openStore(dir, storeKeyHex) {
  const file = path.join(dir, STORE_FILE);
  if (!fs.existsSync(file)) return { file, exists: false, sealed: false, db: {} };
  const raw = fs.readFileSync(file, 'utf-8');
  if (!isSealedStoreText(raw)) return { file, exists: true, sealed: false, db: JSON.parse(raw) };
  const keyHex = String(storeKeyHex || '').trim();
  if (!/^[a-fA-F0-9]{64}$/.test(keyHex)) throw new Error('المخزن مقفول ومفتاحه مش متاح — اقفل البرنامج وافتحه تاني وجرب.');
  const box = JSON.parse(raw);
  const decipher = crypto.createDecipheriv('aes-256-gcm', Buffer.from(keyHex, 'hex'), Buffer.from(String(box.iv), 'base64'));
  decipher.setAuthTag(Buffer.from(String(box.tag), 'base64'));
  const plain = Buffer.concat([decipher.update(Buffer.from(String(box.data), 'base64')), decipher.final()]).toString('utf8');
  return { file, exists: true, sealed: true, db: JSON.parse(plain) };
}

function sealStore(plain, keyHex) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', Buffer.from(keyHex, 'hex'), iv);
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return JSON.stringify({ sealed: 'v1', iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: body.toString('base64') });
}

const idsOf = (rows) => new Set((Array.isArray(rows) ? rows : []).map((row) => String((row && row.id) || '')).filter(Boolean));

/**
 * الاستيراد نفسه. بيرجّع عدّ لكل مجموعة: كان كام، اتضاف كام، بقى كام —
 * والعدّ بيتقاس من المخزن على القرص بعد الكتابة مش من الملف.
 */
function importOldBackup({ archivePath, dataDir, storeKeyHex }) {
  if (!dataDir || !fs.existsSync(dataDir)) throw new Error('مجلد بيانات المكتب مش موجود.');
  const data = readArchive(archivePath);
  const { format, createdAt, plan, skippedDeleted } = planImport(data);
  const total = Object.values(plan).reduce((sum, rows) => sum + rows.length, 0);
  if (total === 0) {
    throw new Error('النسخة دي مفيهاش أي سجل معروف (موكلين، قضايا، جلسات…). مفيش حاجة اتلمست في المكتب.');
  }
  const store = openStore(dataDir, storeKeyHex);
  const db = store.db || {};
  const report = {};
  for (const item of COLLECTIONS) {
    const incoming = plan[item.store];
    if (!incoming) continue;
    const existing = Array.isArray(db[item.store]) ? db[item.store] : [];
    const known = idsOf(existing);
    const fresh = incoming.filter((row) => {
      const id = String((row && row.id) || '');
      if (!id || known.has(id)) return false;
      known.add(id);
      return true;
    });
    report[item.store] = { label: item.label, before: existing.length, added: fresh.length, after: existing.length + fresh.length };
    if (fresh.length > 0) db[item.store] = [...existing, ...fresh];
  }
  const addedTotal = Object.values(report).reduce((sum, row) => sum + row.added, 0);
  if (addedTotal === 0) {
    throw new Error('كل سجلات النسخة موجودة في المكتب بالفعل — مفيش حاجة اتضافت. المكتب زي ما هو.');
  }
  // نسخة أمان بسيطة جنب المخزن قبل أي كتابة: الاستيراد مالوش رجوع من غيره.
  let keptAt = '';
  if (store.exists) {
    keptAt = path.join(path.dirname(store.file), `store-before-import-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
    fs.copyFileSync(store.file, keptAt);
    if (!fs.existsSync(keptAt) || fs.statSync(keptAt).size === 0) {
      throw new Error('ما قدرتش أحفظ نسخة أمان قبل الاستيراد — مفيش حاجة اتغيّرت.');
    }
  }
  db.updated_at = new Date().toISOString();
  const plain = JSON.stringify(db, null, 2);
  const out = store.sealed && /^[a-fA-F0-9]{64}$/.test(String(storeKeyHex || '').trim())
    ? sealStore(plain, String(storeKeyHex).trim())
    : plain;
  const tmp = `${store.file}.import-${Date.now()}`;
  fs.writeFileSync(tmp, out, { mode: 0o600 });
  fs.renameSync(tmp, store.file);

  // التحقق: نقرا المخزن من القرص تاني ونعدّ. أي فرق = فشل مسمّى.
  const after = openStore(dataDir, storeKeyHex).db || {};
  for (const [key, row] of Object.entries(report)) {
    const got = Array.isArray(after[key]) ? after[key].length : 0;
    if (got !== row.after) {
      throw new Error(`الاستيراد ما تمّتش: ${row.label} المفروض ${row.after} بعد الاستيراد، واللي على القرص ${got}.`);
    }
  }
  return {
    ok: true,
    format,
    createdAt,
    skippedDeleted,
    collections: report,
    addedTotal,
    file: path.basename(String(archivePath || '')),
    keptAt,
    // الهوية والأجهزة والإعدادات مش جزء من الاستيراد، وبنقولها صريحة.
    ignored: ['officeDevice', 'trusted_devices', 'pending_approvals', 'settings', 'tombstones'],
  };
}

module.exports = { importOldBackup, planImport, detect, STORE_FILE, COLLECTIONS };
