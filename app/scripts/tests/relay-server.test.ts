/**
 * خادم الريلاي: مين يشغّله.
 *
 * اللي بيتحرس عليه: تليفون المدير العام بس هو اللي بيخدم المحامين. جهاز محامي
 * ما بيفتحش خادم، وما بيدّيش حد على الشبكة يقدر يكلّمه.
 */
import assert from 'node:assert/strict';
import { RELAY_DEFAULT_PORT, shouldRunRelayServer } from '../../src/lib/relayServer';

let passed = 0;
const check = (label: string, fn: () => void) => { fn(); passed += 1; console.log(`PASS  ${label}`); };

check('تليفون المدير العام بيشغّل الخادم', () => {
  assert.equal(shouldRunRelayServer('office_host', true), true);
});

check('جهاز محامي ما بيشغّلش خادم', () => {
  assert.equal(shouldRunRelayServer('lawyer_device', true), false);
});

check('نسخة سطح المكتب ما بتشغّلش خادم التليفون', () => {
  assert.equal(shouldRunRelayServer('office_desktop', false), false);
  assert.equal(shouldRunRelayServer('office_host', false), false, 'الدور لوحده مش كفاية: لازم قشرة تليفون');
});

check('دور غير معروف ما بيشغّلش خادم', () => {
  assert.equal(shouldRunRelayServer(null, true), false);
  assert.equal(shouldRunRelayServer('', true), false);
  assert.equal(shouldRunRelayServer('nonsense', true), false);
});

check('المنفذ ثابت ومعروف عشان العنوان المعروض يبقى هو اللي بيتكتب', () => {
  assert.equal(RELAY_DEFAULT_PORT, 8099);
});

console.log(`relay server: ${passed} checks passed`);
console.log('RELAY_SERVER_OK');
