/**
 * بوابة المحامي: خيارين مستقلين، والحارس ثابت.
 */
import assert from 'node:assert/strict';
import { decideLawyerEntry, relayLawyerProfile } from '../../src/lib/lawyerEntry';
import { isUnpairedNativeDevice } from '../../src/lib/officeLink';

let passed = 0;
const check = (label: string, fn: () => void) => { fn(); passed += 1; console.log(`PASS  ${label}`); };

const lawyer = { isLawyerDevice: true, relayLink: null, hasOfficeProfile: false };

check('محامي مش مربوط: بوابة بخيارين، مش داخل', () => {
  const decision = decideLawyerEntry(lawyer);
  assert.equal(decision.showsGate, true);
  assert.equal(decision.entersApp, false);
  assert.equal(decision.openedWith, null);
});

check('مربوط بتليفون المدير العام: بيدخل على طول', () => {
  const decision = decideLawyerEntry({ ...lawyer, relayLink: { address: 'http://10.0.2.15:8099', token: 't' } });
  assert.equal(decision.entersApp, true);
  assert.equal(decision.openedWith, 'relay');
});

check('مربوط بجهاز المكتب: بيدخل برضه — الخيار القديم ما اتشالش', () => {
  const decision = decideLawyerEntry({ ...lawyer, hasOfficeProfile: true });
  assert.equal(decision.entersApp, true);
  assert.equal(decision.openedWith, 'office');
});

check('الاتنين مع بعض: الربط بالمدير العام هو اللي بيفتح', () => {
  const decision = decideLawyerEntry({
    ...lawyer,
    relayLink: { address: 'http://10.0.2.15:8099', token: 't' },
    hasOfficeProfile: true,
  });
  assert.equal(decision.openedWith, 'relay');
});

check('نسخة المكتب أو تليفون المدير العام: البوابة دي مش بتاعتهم', () => {
  assert.equal(decideLawyerEntry({ ...lawyer, isLawyerDevice: false }).showsGate, false);
});

check('الحارس: جهاز مش متفعّل ما بيسحبش من أي مكتب', () => {
  assert.equal(
    isUnpairedNativeDevice({ isDesktopShell: false, isNativeShell: true, hasPairingToken: false }),
    true
  );
});

check('بروفايل المحامي الداخل بربط المدير العام: دور محامي مش مدير', () => {
  const profile = relayLawyerProfile({ address: 'http://a:8099', token: 't', deviceId: 'dev-1', deviceName: 'أحمد', role: 'assistant_lawyer' });
  assert.equal(profile.role, 'assistant_lawyer');
  assert.equal(profile.uid, 'relay-dev-1');
  assert.equal(profile.branchId, 'main');
});

console.log(`lawyer entry: ${passed} checks passed`);
console.log('LAWYER_ENTRY_OK');
