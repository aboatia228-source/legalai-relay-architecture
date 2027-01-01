'use strict';
/**
 * منفّذ عمليات النسخ الاحتياطي لنسخة Tauri — عملية واحدة بس: استيراد نسخ
 * البرنامج القديمة (JSON).
 *
 * نظام النسخة الكاملة المشفرة (.laip) اتشال بقرار صاحب المكتب. اللي فضل:
 * استرجاع ملفات JSON القديمة، وهو بيقرا الملف ويضيف سجلاته للمخزن.
 *
 * القواعد:
 *  - العملية بتاخد مسار الملف في الطلب، والعبارة/المفتاح مش بيتكتبوا على القرص.
 *  - الغلاف (Rust) بيوقف الهب قبل العملية، عشان المخزن ما يتكتبش من طرفين.
 *  - أي فشل بيرجع رسالة مسمّاة على stdout، والشاشة بتعرضها زي ما هي.
 */
const fs = require('node:fs');
const path = require('node:path');
const { say, readJob } = require('./hostCommon.cjs');
const jsonImport = require('./jsonImport.cjs');

const restoreFile = (dataDir) => path.join(String(dataDir || ''), 'last-restore.json');

function writeRestoreResult(dataDir, value) {
  try {
    fs.mkdirSync(String(dataDir || ''), { recursive: true });
    fs.writeFileSync(restoreFile(dataDir), JSON.stringify(value, null, 2), 'utf-8');
  } catch { /* الشاشة هتقول النتيجة من الرد نفسه */ }
}

(async () => {
  let job = {};
  try {
    job = await readJob();
    const op = String(job.op || '');
    if (op === 'import-json') {
      // نسخ البرنامج القديمة: إضافة مش استبدال، والهوية والأجهزة ما بتستوردش.
      const res = jsonImport.importOldBackup({
        archivePath: job.archivePath,
        dataDir: job.dataDir,
        storeKeyHex: process.env.LEGALAI_STORE_KEY,
      });
      writeRestoreResult(job.dataDir, {
        ok: true,
        imported: true,
        format: res.format,
        collections: res.collections,
        addedTotal: res.addedTotal,
        file: res.file,
        archiveCreatedAt: res.createdAt,
        keptAt: res.keptAt,
        at: new Date().toISOString(),
      });
      say({ ok: true, result: res });
    } else {
      say({ ok: false, error: 'عملية غير معروفة' });
      process.exitCode = 2;
    }
  } catch (err) {
    say({ ok: false, error: String((err && err.message) || err) });
    process.exitCode = 1;
  }
})();
