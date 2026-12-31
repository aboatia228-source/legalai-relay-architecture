/**
 * حارس: الـQR بتاع ربط المحامي ما بيحملش أكتر من الكود المكتوب.
 *
 * اللي بنحميه: عنوان، كود، وقت انتهاء — وبس. مفيش توكن ولا مفتاح، والكود
 * المنتهي بيترفض برسالته، والكود اللي جواه حاجة زيادة بيترفض قبل ما الشاشة
 * تتملى نص-نص.
 */
import assert from 'node:assert/strict';
import {
  RELAY_CODE_TTL_MS,
  RELAY_QR_PROTOCOL,
  buildRelayQrPayload,
  parseRelayQr,
  relayCodeExpiry,
} from '../../src/lib/relayQr';

const issued = Date.parse('2026-12-31T18:00:00.000Z');
const expiresAt = relayCodeExpiry(issued);
const payload = buildRelayQrPayload({ address: '192.168.1.7:8099', code: 'HZS-XGQ', expiresAt });

// 1) المحتوى: تلات حقول بالظبط، ومفيش أي سر جواه.
const parsedJson = JSON.parse(payload);
assert.deepEqual(Object.keys(parsedJson), ['proto', 'address', 'code', 'expiresAt']);
assert.equal(parsedJson.proto, RELAY_QR_PROTOCOL);
assert.equal(parsedJson.address, '192.168.1.7:8099');
assert.equal(parsedJson.code, 'HZS-XGQ');
assert.ok(!/token|secret|password|key/i.test(payload), 'الـQR ما بيحملش أي سر');

// 2) الرجوع: اللي اتبني بيتقرا بنفس العنوان والكود.
const roundtrip = parseRelayQr(payload, { now: issued + 1000 });
assert.equal(roundtrip.ok, true);
if (roundtrip.ok) {
  assert.equal(roundtrip.data.address, '192.168.1.7:8099');
  assert.equal(roundtrip.data.code, 'HZS-XGQ');
  assert.equal(roundtrip.data.expiresAt, expiresAt);
}

// 3) وقت الانتهاء = عمر الكود المكتوب بالظبط.
assert.equal(Date.parse(expiresAt) - issued, RELAY_CODE_TTL_MS);

// 4) كود منتهي: يترفض بالاسم والرسالة.
const expired = parseRelayQr(payload, { now: issued + RELAY_CODE_TTL_MS + 1 });
assert.equal(expired.ok, false);
if (!expired.ok) {
  assert.equal(expired.error, 'EXPIRED');
  assert.ok(expired.message.includes('انتهت'), 'الرسالة تقول إن الكود انتهى');
}

// 5) كود جواه توكن: يترفض كله، ما يتقراش نص-نص.
const withToken = parseRelayQr(
  JSON.stringify({ proto: RELAY_QR_PROTOCOL, address: '10.0.0.5:8099', code: 'HZS-XGQ', expiresAt, token: 'abc' })
);
assert.equal(withToken.ok, false);
if (!withToken.ok) assert.equal(withToken.error, 'TOO_MUCH');

// 6) أي حقل زيادة (حتى لو مش سر): يترفض.
const withExtra = parseRelayQr(
  JSON.stringify({ proto: RELAY_QR_PROTOCOL, address: '10.0.0.5:8099', code: 'HZS-XGQ', expiresAt, role: 'assistant_lawyer' })
);
assert.equal(withExtra.ok, false);
if (!withExtra.ok) assert.equal(withExtra.error, 'TOO_MUCH');

// 7) نسخة بروتوكول تانية.
const wrongProto = parseRelayQr(
  JSON.stringify({ proto: 'legalai-pair-v1', address: '10.0.0.5:8099', code: 'HZS-XGQ', expiresAt })
);
assert.equal(wrongProto.ok, false);
if (!wrongProto.ok) assert.equal(wrongProto.error, 'UNSUPPORTED_VERSION');

// 8) نص مش كود ربط أصلاً.
const garbage = parseRelayQr('https://example.com', { now: issued });
assert.equal(garbage.ok, false);
if (!garbage.ok) assert.equal(garbage.error, 'NOT_RELAY_QR');

// 9) كود ناقص، وكود بشكله الغلط.
const noCode = parseRelayQr(JSON.stringify({ proto: RELAY_QR_PROTOCOL, address: '10.0.0.5:8099', expiresAt }), { now: issued });
assert.equal(noCode.ok, false);
if (!noCode.ok) assert.equal(noCode.error, 'MISSING_FIELD');

const badCode = parseRelayQr(
  JSON.stringify({ proto: RELAY_QR_PROTOCOL, address: '10.0.0.5:8099', code: 'AB', expiresAt }),
  { now: issued }
);
assert.equal(badCode.ok, false);
if (!badCode.ok) assert.equal(badCode.error, 'BAD_CODE_SHAPE');

console.log('relay qr: 9/9 — عنوان وكود ومدة، ومفيش سر جواه');
console.log('RELAY_QR_OK');
