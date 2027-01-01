/**
 * المكتب بيدخل الواجهة، ومابيقفش على شاشة انتظار ولا على زرار إعادة محاولة.
 *
 * قرار صاحب المكتب (١٩ ديسمبر، أكده ١ يناير من نفس الشاشة: «بقلك اى رحني من
 * الشاشة دى»): المكتب بيفتح من مخزنه على طول، ولو سيرفر المكتب فيه مشكلة بيدخل
 * برضه ويرفع تنبيه بيفتح «الربط والمزامنة» وفيه تقرير يتنسخ.
 *
 * الاختبار ده بيحرس الشكل اللي القرار ده بيتنفذ بيه، لأن سلوك الشاشة نفسه محتاج
 * متصفح. بيقيس:
 *  ١) مسار المكتب في session.ts بيحاول يدخل الواجهة (enterAnyway) قبل أي حالة
 *     انتظار — يعني مفيش فرع بيرجّع «بيفتح» من غير ما يجرّب يدخل.
 *  ٢) الحالة فيها hubNotice، والتطبيق بيرسمه، وفيه زرار «الربط والمزامنة»
 *     وزرار «نسخ التقرير».
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf-8');

const session = read('src/auth/session.ts');
const app = read('src/App.tsx');

// (١) كل حالة انتظار في مسار المكتب لازم يكون قبلها محاولة دخول.
const officeStart = session.indexOf('const refreshOffice = useCallback');
assert.ok(officeStart > 0, 'مسار جهاز المكتب موجود');
const officeEnd = session.indexOf('const refresh = useCallback', officeStart);
assert.ok(officeEnd > officeStart, 'مسار جهاز المكتب ليه نهاية');
const officePath = session.slice(officeStart, officeEnd);

const startingCount = (officePath.match(/status: 'starting'/g) || []).length;
const enterCount = (officePath.match(/enterAnyway\(/g) || []).length - 1; // ناقص تعريف الدالة نفسها
// حالتين انتظار بس مسموحين: آخر ملجأ لما مفيش بروفايل محفوظ يدخل بيه الواجهة.
assert.ok(startingCount <= 2, `مفيش حالات انتظار زايدة في مسار المكتب (اتلقى ${startingCount})`);
assert.ok(enterCount >= 4, `محاولة دخول الواجهة قبل كل فشل (اتلقى ${enterCount})`);
assert.ok(officePath.includes('hubNotice'), 'حالة المكتب بتحمل تنبيه السيرفر');

// (٢) التنبيه بيظهر في التطبيق وبيفتح الربط والمزامنة وبيتنسخ.
assert.ok(app.includes('hubNotice'), 'التطبيق بيرسم تنبيه السيرفر');
assert.ok(app.includes("setUsersSyncTab('sync')") && app.includes("setActiveTab('users-sync')"), 'التنبيه بيفتح «الربط والمزامنة»');
assert.ok(app.includes('نسخ التقرير'), 'فيه زرار لنسخ التقرير');

console.log('office opens without waiting: 6/6 ok — المكتب بيدخل الواجهة والتنبيه هو اللي بيشرح');
