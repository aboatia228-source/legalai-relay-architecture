/**
 * سؤال أول فتح: متى يتسأل ومتى لأ، وإن الإجابة هي اللي بتحكم.
 *
 * اللي بيتحرس عليه: الصلاحيات ما بتتحولش لتليفون لمجرد إنه ثبّت التطبيق،
 * والجهاز اللي اتحسم أمره قبل كده ما بيتسألش تاني.
 */
import assert from 'node:assert/strict';
import { shouldAskFirstRunRole } from '../../src/lib/firstRunRole';
import { isUnpairedNativeDevice, resolveOfficeLink } from '../../src/lib/officeLink';
import { keepsLocalStore, resolveAppRole } from '../../src/lib/appRole';

let passed = 0;
const check = (label: string, fn: () => void) => { fn(); passed += 1; console.log(`PASS  ${label}`); };

const fresh = {
  shellIsOfficeDesktop: false,
  storedRole: null as string | null,
  hasPairingToken: false,
  hasCachedProfile: false,
};

check('تليفون جديد من غير أي هوية: يتسأل', () => {
  assert.equal(shouldAskFirstRunRole(fresh), true);
});

check('بعد ما يجاوب: ما يتسألش تاني', () => {
  assert.equal(shouldAskFirstRunRole({ ...fresh, storedRole: 'office_host' }), false);
  assert.equal(shouldAskFirstRunRole({ ...fresh, storedRole: 'lawyer_device' }), false);
});

check('جهاز مربوط أو عليه بروفايل: ما يتسألش', () => {
  assert.equal(shouldAskFirstRunRole({ ...fresh, hasPairingToken: true }), false);
  assert.equal(shouldAskFirstRunRole({ ...fresh, hasCachedProfile: true }), false);
});

check('نسخة سطح المكتب: ما يتسألش أبداً', () => {
  assert.equal(shouldAskFirstRunRole({ ...fresh, shellIsOfficeDesktop: true }), false);
});

check('إجابة «مدير عام» بتخلي التطبيق مكتب، ومخزنه على الجهاز', () => {
  const role = resolveAppRole({ shellKind: 'android', chosenRole: 'office_host' });
  assert.equal(role, 'office_host');
  assert.equal(keepsLocalStore(role), true);
});

check('إجابة «جهاز محامي» بتخليه يربط زي النهاردة', () => {
  assert.equal(resolveAppRole({ shellKind: 'android', chosenRole: 'lawyer_device' }), 'lawyer_device');
});

check('الحارس: حتى مدير عام مش متفعّل ما بيسحبش من أي مكتب', () => {
  assert.equal(
    isUnpairedNativeDevice({ isDesktopShell: false, isNativeShell: true, hasPairingToken: false }),
    true
  );
  assert.equal(
    resolveOfficeLink({ isDesktopShell: false, isNativeShell: true, hasPairingToken: false }),
    'local'
  );
});

check('دور غلط محفوظ ما بيتقبلش كإجابة', () => {
  assert.equal(shouldAskFirstRunRole({ ...fresh, storedRole: 'nonsense' }), true);
  assert.equal(shouldAskFirstRunRole({ ...fresh, storedRole: '' }), true);
});

console.log(`first run role: ${passed} checks passed`);
console.log('FIRST_RUN_ROLE_OK');
