/**
 * حارس: المسحة بتربط فعلاً، وكل فشل بيطلع برسالته.
 *
 * اللي بنحميه: كود منتهي ما بينداش الربط خالص، رفض الخادم بيوصل للمحامي بنصه
 * (مش ضغطة ساكتة)، والبوابة فضلت فيها الطريقتين: المسحة والكتابة بالإيد،
 * ومسار جهاز المكتب ما اتشالش.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { RELAY_CODE_TTL_MS, buildRelayQrPayload, pairFromScanText, relayCodeExpiry } from '../../src/lib/relayQr';

const issued = Date.parse('2026-12-31T18:00:00.000Z');
const expiresAt = relayCodeExpiry(issued);
const freshPayload = buildRelayQrPayload({ address: '192.168.1.7:8099', code: 'HZS-XGQ', expiresAt });

async function main() {
  let calls = 0;
  const pairOk = async () => {
    calls += 1;
    return { ok: true, link: { address: '192.168.1.7:8099', token: 't', deviceId: 'd' } };
  };

  // 1) كود منتهي: الربط ما بيتنداش أصلاً، والرسالة تقول انتهى.
  const expired = await pairFromScanText({
    text: freshPayload,
    deviceName: 'جهاز محامي',
    pair: pairOk,
    now: issued + RELAY_CODE_TTL_MS + 5000,
  });
  assert.equal(expired.ok, false);
  if (!expired.ok) assert.ok(expired.message.includes('انتهت'), 'رسالة الانتهاء وصلت');
  assert.equal(calls, 0, 'الكود المنتهي ما بيكلّمش الخادم');

  // 2) مسحة سليمة: الربط بيحصل مرة واحدة وبيرجع التوكن.
  const good = await pairFromScanText({
    text: freshPayload,
    deviceName: 'جهاز محامي',
    pair: pairOk,
    now: issued + 1000,
  });
  assert.equal(good.ok, true);
  assert.equal(calls, 1, 'المسحة السليمة بتكلّم الخادم مرة واحدة');

  // 3) الخادم رفض الكود: الرسالة بتوصل للمحامي بنصها، مش سكوت.
  const rejected = await pairFromScanText({
    text: freshPayload,
    deviceName: 'جهاز محامي',
    pair: async () => ({ ok: false, error: 'الكود مش مطابق. خد الكود الحالي من شاشة المدير العام.' }),
    now: issued + 1000,
  });
  assert.equal(rejected.ok, false);
  if (!rejected.ok) assert.ok(rejected.message.includes('مش مطابق'), 'سبب الرفض بيوصل زي ما هو');

  // 4) اللي اتقرا مش كود ربط: رسالة مفهومة، وما بيكلّمش الخادم.
  calls = 0;
  const notOurs = await pairFromScanText({
    text: 'https://example.com/whatever',
    deviceName: 'جهاز محامي',
    pair: pairOk,
    now: issued,
  });
  assert.equal(notOurs.ok, false);
  if (!notOurs.ok) assert.ok(notOurs.message.length > 10, 'في رسالة مفهومة');
  assert.equal(calls, 0);

  // 5) البوابة: المسحة موجودة، والكتابة بالإيد فضلت، ومسار المكتب ما اتشالش.
  const gate = readFileSync(path.resolve('src/components/LawyerEntryGate.tsx'), 'utf8');
  assert.match(gate, /<RelayScanButton/, 'زرار المسح في البوابة');
  assert.match(gate, /data-gate-field="relay-address"/, 'خانة العنوان فضلت');
  assert.match(gate, /data-gate-field="relay-code"/, 'خانة الكود فضلت');
  assert.match(gate, /data-gate-path="office"/, 'مسار جهاز المكتب فضل زي ما هو');

  // 6) كارت المدير العام: بيرسم QR من نفس الموديول، وما بيحطش توكن.
  const card = readFileSync(path.resolve('src/components/RelayPairingCard.tsx'), 'utf8');
  assert.match(card, /data-relay-qr="1"/, 'الـQR مرسوم على الكارت');
  assert.match(card, /buildRelayQrPayload/, 'الكارت بيبني نفس المحتوى المفحوص');
  assert.ok(!/token/i.test(card), 'الكارت ما بيحطش توكن في الـQR');

  console.log('relay scan pair: 6/6 — المسحة بتربط، وكل فشل برسالته');
  console.log('RELAY_SCAN_PAIR_OK');
}

void main();
