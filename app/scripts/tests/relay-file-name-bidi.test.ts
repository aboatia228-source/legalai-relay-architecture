/**
 * حارس: اسم المستند على كارت المدير العام بيتقري بترتيبه، والقيمة ما اتلمستش.
 *
 * الاسم بيخلط عربي ولاتيني وتاريخ: «توكيل - 2026-12-31.pdf». مع اتجاه تلقائي
 * الفقرة بتبقى RTL والأرقام بتتقلب فبيتقري «pdf.31-12-2026». الحل في العرض
 * بس: اتجاه LTR وعزل ثنائي الاتجاه. الملف المخزَّن ما بيتغيرش ولا حرف.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const source = readFileSync(path.resolve('src/components/RelayPairingCard.tsx'), 'utf8');

// 1) القيمة بتتعرض زي ما هي.
assert.match(source, /\{upload\.fileName\}/, 'اسم الملف لازم يتعرض من قيمته المخزنة زي ما هي');

// 2) مفيش أي معالجة للاسم قبل العرض (تاريخ، تقسيم، استبدال).
for (const pattern of [/fileName\.replace\(/, /fileName\.split\(/, /formatRelayFileName\(/, /new Date\([^)]*fileName/]) {
  assert.ok(!pattern.test(source), `اسم الملف ما يتعالجش قبل العرض: ${pattern}`);
}

// 3) الاتجاه والعزل على عنصر الاسم نفسه.
const nameBlock = source.slice(source.indexOf('{upload.fileName}') - 600, source.indexOf('{upload.fileName}'));
assert.match(nameBlock, /dir="ltr"/, 'عنصر اسم الملف لازم يكون dir="ltr"');
assert.match(nameBlock, /unicodeBidi:\s*'isolate'/, 'لازم عزل ثنائي الاتجاه على عنصر الاسم');
assert.ok(!/dir="auto"/.test(nameBlock), 'dir="auto" بيرجّع قلب الأرقام');

console.log('relay file name bidi: 3/3 — الاسم بترتيبه والقيمة ما اتلمستش');
console.log('RELAY_FILE_NAME_BIDI_OK');
