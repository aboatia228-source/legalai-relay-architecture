/**
 * كود الربط: التطبيع والشكل.
 *
 * اللي بيتحرس عليه: المحامي يكتب الكود بأي شكل (مسافات، شُرَط، حروف صغيرة)
 * ويتقبل، والكود الغلط أو الناقص ما يتقبلش.
 */
import assert from 'node:assert/strict';
import { formatPairingCode, formatRelayAddress, isPairingCodeShape, normalizePairingCode } from '../../src/lib/relayPairing';

let passed = 0;
const check = (label: string, fn: () => void) => { fn(); passed += 1; console.log(`PASS  ${label}`); };

check('نفس الكود بأشكال كتابة مختلفة', () => {
  assert.equal(normalizePairingCode('abc-234'), 'ABC234');
  assert.equal(normalizePairingCode(' ABC 234 '), 'ABC234');
  assert.equal(normalizePairingCode('ABC234'), 'ABC234');
});

check('الشكل الصح ستة حروف/أرقام', () => {
  assert.equal(isPairingCodeShape('ABC-234'), true);
  assert.equal(isPairingCodeShape('ab23cd'), true);
  assert.equal(isPairingCodeShape('ABC12'), false, 'خمسة مش كود');
  assert.equal(isPairingCodeShape('ABCD1234'), false, 'تمانية مش كود');
  assert.equal(isPairingCodeShape(''), false);
});

check('حروف بتتلخبط في الكتابة مش من الأبجدية', () => {
  assert.equal(isPairingCodeShape('AB0O12'), false, 'صفر وO مش مسموحين');
  assert.equal(isPairingCodeShape('AB1I23'), false, 'واحد وI مش مسموحين');
});

check('العرض المقروء بيحط الشرطة في نص الكود', () => {
  assert.equal(formatPairingCode('abc234'), 'ABC-234');
  assert.equal(formatPairingCode('ABC-234'), 'ABC-234');
});

check('عنوان الريلاي بياخد المنفذ لو مش مكتوب', () => {
  assert.equal(formatRelayAddress('192.168.1.7'), '192.168.1.7:8099');
  assert.equal(formatRelayAddress('192.168.1.7:8099'), '192.168.1.7:8099');
  assert.equal(formatRelayAddress(''), '', 'عنوان مش معروف ما نخترعش واحد');
});

console.log(`relay pairing: ${passed} checks passed`);
console.log('RELAY_PAIRING_OK');
