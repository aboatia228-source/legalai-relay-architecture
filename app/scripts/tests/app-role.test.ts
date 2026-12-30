/**
 * دور التطبيق: القرار والترحيل.
 *
 * اللي بيتحرس عليه: مفيش جهاز موجود بيتغيّر معناه لوحده. نسخة سطح المكتب
 * تفضل مكتب، والجهاز المربوط يفضل محامي، وتطبيق المدير العام مخزنه على الجهاز
 * وعنده صلاحيات المكتب.
 */
import assert from 'node:assert/strict';
import { hasOfficeCapabilities, keepsLocalStore, resolveAppRole } from '../../src/lib/appRole';

let passed = 0;
const check = (label: string, fn: () => void) => { fn(); passed += 1; console.log(`PASS  ${label}`); };

check('نسخة سطح المكتب تفضل مكتب مهما كان', () => {
  assert.equal(resolveAppRole({ shellKind: 'office' }), 'office_desktop');
  assert.equal(resolveAppRole({ shellKind: 'office', storedRole: 'lawyer_device' }), 'lawyer_device', 'المحفوظ بيغلب القشرة');
});

check('جهاز مربوط قبل الترحيل يفضل محامي', () => {
  assert.equal(resolveAppRole({ shellKind: 'android', pairedAsLawyer: true }), 'lawyer_device');
  assert.equal(resolveAppRole({ shellKind: 'android' }), 'lawyer_device', 'الافتراضي محامي زي النسخة الحالية');
});

check('اختيار المستخدم بيغلب كل حاجة', () => {
  assert.equal(resolveAppRole({ shellKind: 'office', chosenRole: 'office_host' }), 'office_host');
  assert.equal(resolveAppRole({ shellKind: 'android', storedRole: 'lawyer_device', chosenRole: 'office_host' }), 'office_host');
});

check('الدور المحفوظ بيفضل زي ما هو بعد إعادة التشغيل', () => {
  assert.equal(resolveAppRole({ shellKind: 'android', storedRole: 'office_host' }), 'office_host');
});

check('الدور الغلط أو الفاضي ما بيكسرش القرار', () => {
  assert.equal(resolveAppRole({ storedRole: 'nonsense' }), 'lawyer_device');
  assert.equal(resolveAppRole({ storedRole: '' }), 'lawyer_device');
  assert.equal(resolveAppRole({}), 'lawyer_device');
});

check('تطبيق المدير العام: مخزن على الجهاز وصلاحيات مكتب', () => {
  assert.equal(keepsLocalStore('office_host'), true);
  assert.equal(hasOfficeCapabilities('office_host'), true);
  assert.equal(keepsLocalStore('office_desktop'), false, 'سطح المكتب مخزنه الهب مش كاش');
  assert.equal(hasOfficeCapabilities('office_desktop'), true);
  assert.equal(keepsLocalStore('lawyer_device'), true);
  assert.equal(hasOfficeCapabilities('lawyer_device'), false);
});

console.log(`app role: ${passed} checks passed`);
console.log('APP_ROLE_OK');
