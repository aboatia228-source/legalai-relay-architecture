/**
 * تطبيق المدير العام: هو المكتب، ومخزنه على الجهاز.
 *
 * اللي بيتحرس عليه: التثبيت الجديد على تليفون بيبدأ مديراً عاماً بصلاحية كاملة،
 * والدور المحفوظ بيغلب (جهاز محامي مربوط ما بيتحوّلش لمكتب)، وسطح المكتب
 * بيفضل سطح مكتب مهما كان الافتراضي.
 */
import assert from 'node:assert/strict';
import { hasOfficeCapabilities, keepsLocalStore, resolveAppRole } from '../../src/lib/appRole';
import { GM_HOST_UID, gmHostProfile, isGmHostProfile } from '../../src/lib/gmHost';
import { DEFAULT_BRANCH_ID } from '../../src/auth/roles';

let passed = 0;
const check = (label: string, fn: () => void) => { fn(); passed += 1; console.log(`PASS  ${label}`); };

check('تفعيل صريح: التليفون يبقى مديراً عاماً لما الدور يتحدد', () => {
  assert.equal(resolveAppRole({ shellKind: 'android', chosenRole: 'office_host' }), 'office_host');
  assert.equal(resolveAppRole({ shellKind: 'android', defaultRole: 'office_host' }), 'office_host');
  assert.equal(keepsLocalStore('office_host'), true, 'مخزنه على الجهاز');
  assert.equal(hasOfficeCapabilities('office_host'), true, 'صلاحيات المكتب كاملة');
});

check('تليفون جديد من غير قرار صريح يفضل محامي — مش مكتب بالافتراض', () => {
  assert.equal(resolveAppRole({ shellKind: 'android' }), 'lawyer_device');
});

check('جهاز محامي مربوط قبل كده ما بيتحوّلش لمكتب', () => {
  assert.equal(
    resolveAppRole({ shellKind: 'android', storedRole: 'lawyer_device', defaultRole: 'office_host' }),
    'lawyer_device'
  );
});

check('سطح المكتب بيفضل سطح مكتب مهما كان الافتراضي', () => {
  assert.equal(resolveAppRole({ shellKind: 'office', defaultRole: 'office_host' }), 'office_desktop');
});

check('اختيار المستخدم بيغلب الافتراضي', () => {
  assert.equal(
    resolveAppRole({ shellKind: 'android', chosenRole: 'lawyer_device', defaultRole: 'office_host' }),
    'lawyer_device'
  );
});

check('ملف المدير العام: صلاحية كاملة وفرع افتراضي', () => {
  const profile = gmHostProfile();
  assert.equal(profile.role, 'general_manager');
  assert.equal(profile.uid, GM_HOST_UID);
  assert.equal(profile.branchId, DEFAULT_BRANCH_ID);
  assert.notEqual(profile.disabled, true);
  assert.equal(isGmHostProfile(profile), true);
});

check('ملف مش بتاع المدير العام ما بيتعرفش عليه', () => {
  assert.equal(isGmHostProfile({ uid: 'someone-else' }), false);
  assert.equal(isGmHostProfile(null), false);
  assert.equal(isGmHostProfile({}), false);
});

console.log(`gm host: ${passed} checks passed`);
console.log('GM_HOST_OK');
