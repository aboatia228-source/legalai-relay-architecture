/**
 * القاعدة: جهاز مش متفعّل مابيسحبش بيانات مكتب.
 *
 * دي الحارس الحقيقي ورا سؤال «التليفون ده مدير عام؟»: حتى لو الدور مدير عام،
 * جهاز مش متفعّل بيفتح على مخزنه هو ومش بياخد بيانات مكتب حد تاني.
 */
import assert from 'node:assert/strict';
import { isUnpairedNativeDevice, resolveOfficeLink } from '../../src/lib/officeLink';
import { keepsLocalStore, resolveAppRole } from '../../src/lib/appRole';

let passed = 0;
const check = (label: string, fn: () => void) => { fn(); passed += 1; console.log(`PASS  ${label}`); };

check('تليفون من غير توكن ربط: محلي، مفيش سحب', () => {
  assert.equal(resolveOfficeLink({ isDesktopShell: false, isNativeShell: true, hasPairingToken: false }), 'local');
  assert.equal(isUnpairedNativeDevice({ isDesktopShell: false, isNativeShell: true, hasPairingToken: false }), true);
});

check('تليفون متفعّل بتوكن: بيكلّم المكتب', () => {
  assert.equal(resolveOfficeLink({ isDesktopShell: false, isNativeShell: true, hasPairingToken: true }), 'office');
  assert.equal(isUnpairedNativeDevice({ isDesktopShell: false, isNativeShell: true, hasPairingToken: true }), false);
});

check('سطح المكتب: مخزنه الهب', () => {
  assert.equal(resolveOfficeLink({ isDesktopShell: true, isNativeShell: false, hasPairingToken: false }), 'office');
  assert.equal(isUnpairedNativeDevice({ isDesktopShell: true, isNativeShell: false, hasPairingToken: false }), false);
});

check('دور المدير العام مش بيفتح باب المكتب لوحده', () => {
  const role = resolveAppRole({ shellKind: 'android', chosenRole: 'office_host' });
  assert.equal(role, 'office_host');
  assert.equal(keepsLocalStore(role), true, 'مخزنه على الجهاز');
  // نفس الجهاز قبل التفعيل: بيشتغل محلي ومش بيسحب من أي مكتب.
  assert.equal(
    isUnpairedNativeDevice({ isDesktopShell: false, isNativeShell: true, hasPairingToken: false }),
    true
  );
});

console.log(`office link: ${passed} checks passed`);
console.log('OFFICE_LINK_OK');
