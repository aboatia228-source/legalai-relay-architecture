/**
 * استيراد نسخ البرنامج القديمة: بيتعدّ من المخزن، وما بيقولش «تم» وهو ما استوردش.
 *
 * البلاغ: «لما أعطاني تم تسترجع النسخة، مجبش غير إن إجمالي القضايا الشهر ده ١٦».
 * الملفات اللي في مجلد نسخه (٢٧ نوفمبر) شكلين، والاتنين مش `.laip`:
 *  - تصدير البرنامج القديم: app: LegalAIPro ومجموعاته في الجذر.
 *  - نسخة المزامنة: version: legalai-mesh-backup-v1 وكل حاجة تحت data ككائنات.
 * الكود القديم كان بيقبل التاني كملف سليم، ما يلاقيش مجموعات، ما يستوردش حاجة،
 * ويقول «تم». الاختبار ده بيقيس على الملفات الحقيقية نفسها:
 *  ١) التصدير القديم: ٥٣ موكل، ٢٤ قضية، ٤٣ جلسة، ١٣ حركة مالية، ٧ قيد اطلاع،
 *     ملاحظة — كلهم بيتضافوا فوق اللي موجود، والهوية ما بتتغيّرش.
 *  ٢) نسخة المزامنة على نفس المخزن: بتضيف المستند الجديد بس (نفس المعرّفات)،
 *     فمفيش تكرار.
 *  ٣) نسخة المزامنة على مخزن فاضي: بتضيف نفس الأعداد، والمحذوف ما بيتستوردش.
 *  ٤) نفس الملف تاني: مفيش «تم» — خطأ «موجود بالفعل».
 *  ٥) ملف مش نسخة، وملف JSON تالف: خطأ مسمّى، والمخزن ما اتغيّرش.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const importer = require('../../node-services/jsonImport.cjs');
const EXPORTED = path.join(here, 'fixtures', 'Legal_Office_Backup_2026-11-27.json');
const MESH = path.join(here, 'fixtures', 'backup_2026-11-27T14-36-03-686Z_pre_restore.json');

const cells = [];
const cell = (what, ok, detail) => {
  cells.push({ what, ok, detail });
  assert.ok(ok, `${what}${detail ? ` — ${detail}` : ''}`);
};
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'laip-json-import-'));
const dir = path.join(root, 'office');
fs.mkdirSync(dir, { recursive: true });
const storeFile = path.join(dir, '.office_sync_db.json');
const writeStore = (db) => fs.writeFileSync(storeFile, JSON.stringify(db), 'utf-8');
const readStore = () => JSON.parse(fs.readFileSync(storeFile, 'utf-8'));
const digest = () => fs.readFileSync(storeFile);

// مخزن مكتب فيه بياناته الحالية: موكل وقضية وهوية.
writeStore({
  clients: [{ id: 'live-c1', name: 'موكل موجود' }],
  cases: [{ id: 'live-k1', title: 'قضية موجودة' }],
  sessions: [], financeTransactions: [], officeDevice: { storeInstanceId: 'office-LIVE' },
});

// (١) التصدير القديم
const first = importer.importOldBackup({ archivePath: EXPORTED, dataDir: dir });
cell('التصدير القديم اتعرف', first.format === 'exported', first.format);
cell('الموكلين: ١ موجود + ٥٣ اتضافوا', first.collections.clients.before === 1 && first.collections.clients.added === 53,
  JSON.stringify(first.collections.clients));
cell('القضايا: ١ + ٢٤', first.collections.cases.added === 24, JSON.stringify(first.collections.cases));
cell('الجلسات ٤٣', first.collections.sessions.added === 43, JSON.stringify(first.collections.sessions));
cell('الحركات المالية ١٣', first.collections.financeTransactions.added === 13);
cell('قيد الاطلاع ٧', first.collections.reviewCases.added === 7);
cell('الملاحظات ١', first.collections.notes.added === 1);
cell('إجمالي اللي اتضاف ١٤١', first.addedTotal === 141, String(first.addedTotal));
const afterFirst = readStore();
cell('نسخة أمان اتكتبت جنب المخزن قبل الاستيراد', Boolean(first.keptAt) && fs.existsSync(first.keptAt) && fs.statSync(first.keptAt).size > 0, String(first.keptAt));
cell('ونسخة الأمان فيها المكتب قبل الاستيراد (قضية واحدة)', JSON.parse(fs.readFileSync(first.keptAt, 'utf-8')).cases.length === 1);
cell('اللي كان في المكتب فضل مكانه', afterFirst.cases.some((c) => c.id === 'live-k1'));
cell('هوية المكتب ما اتغيّرتش', afterFirst.officeDevice.storeInstanceId === 'office-LIVE', afterFirst.officeDevice.storeInstanceId);

// (٢) نسخة المزامنة على نفس المخزن: نفس السجلات، فبتضيف المستند بس
const second = importer.importOldBackup({ archivePath: MESH, dataDir: dir });
cell('نسخة المزامنة اتعرفت', second.format === 'mesh', second.format);
cell('مفيش تكرار: الموكلين ما اتضافوش تاني', second.collections.clients.added === 0, JSON.stringify(second.collections.clients));
cell('القضايا ما اتضافوش تاني', second.collections.cases.added === 0);
cell('المستند الجديد اتضاف', second.collections.documents && second.collections.documents.added === 1,
  JSON.stringify(second.collections.documents));
cell('إجمالي التاني ١ بس', second.addedTotal === 1, String(second.addedTotal));
cell('سجلات معلّمة كمحذوفة اتخطّت', second.skippedDeleted > 0, String(second.skippedDeleted));

// (٣) نسخة المزامنة على مخزن فاضي
const freshDir = path.join(root, 'fresh');
fs.mkdirSync(freshDir, { recursive: true });
fs.writeFileSync(path.join(freshDir, '.office_sync_db.json'), JSON.stringify({ clients: [], cases: [] }), 'utf-8');
const fresh = importer.importOldBackup({ archivePath: MESH, dataDir: freshDir });
const freshStore = JSON.parse(fs.readFileSync(path.join(freshDir, '.office_sync_db.json'), 'utf-8'));
cell('على مخزن فاضي: ٥٣ موكل و٢٤ قضية', freshStore.clients.length === 53 && freshStore.cases.length === 24,
  `${freshStore.clients.length}/${freshStore.cases.length}`);
cell('والجلسات ٤٣ والمالية ١٣', freshStore.sessions.length === 43 && freshStore.financeTransactions.length === 13);
cell('والمستندات ١ (المحذوف ما دخلش)', freshStore.documents.length === 1, String(freshStore.documents.length));
cell('الهوية ما اتلمستش في المخزن الفاضي', !freshStore.officeDevice);

// (٤) نفس الملف تاني: مفيش «تم» من غير استيراد
const freshStoreFile = path.join(freshDir, '.office_sync_db.json');
const beforeRepeat = fs.readFileSync(freshStoreFile);
assert.throws(() => importer.importOldBackup({ archivePath: MESH, dataDir: freshDir }), /بالفعل/);
cell('نفس الملف تاني بيرفض بدل ما يقول تم', true);
cell('والمخزن ما اتغيّرش', Buffer.compare(beforeRepeat, fs.readFileSync(freshStoreFile)) === 0);

// (٥) ملف مش نسخة، وملف تالف
const junk = path.join(root, 'junk.json');
fs.writeFileSync(junk, JSON.stringify({ hello: 'world', list: [1, 2, 3] }), 'utf-8');
assert.throws(() => importer.importOldBackup({ archivePath: junk, dataDir: dir }), /مش نسخة من البرنامج/);
cell('ملف مش نسخة بيرفض بالاسم', true);
const broken = path.join(root, 'broken.json');
fs.writeFileSync(broken, '{ "clients": [', 'utf-8');
assert.throws(() => importer.importOldBackup({ archivePath: broken, dataDir: dir }), /JSON/);
cell('ملف تالف بيرفض بالسبب', true);
cell('المخزن لسه فيه اللي اتضاف', readStore().clients.length === 54);

fs.rmSync(root, { recursive: true, force: true });
console.log(`json import: ${cells.length}/${cells.length} ok — نسخ ٢٧ نوفمبر الحقيقية: ٥٣ موكل، ٢٤ قضية، ٤٣ جلسة، والهوية ما اتغيّرتش`);
