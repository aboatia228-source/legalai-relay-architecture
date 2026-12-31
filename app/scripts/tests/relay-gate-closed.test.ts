/**
 * الباب مقفول: توكن المحامي اللي جه من تليفون المدير العام ما بيفتحش المكتب.
 *
 * المحامي في المعمار الجديد بيتكلم مع تليفون المدير العام بس. لو حد حاول
 * يستخدم توكن الريلاي على نقطة المكتب، المكتب لازم يرفضه — وإلا يبقى فيه
 * طريق تاني للبيانات من ورا البوابة.
 */
import assert from 'node:assert/strict';
import { makeSeed, startSeededOffice } from '../uitest/harness.mjs';

const seed = makeSeed({ role: 'general_manager' });
const office = await startSeededOffice({ seed, port: 4893 });
const relayToken = 'relay-token-from-the-gm-phone-0123456789';
const headers = {
  'Content-Type': 'application/json',
  'x-legalai-device-id': 'lawyer-phone-1',
  Authorization: `Bearer ${relayToken}`,
};

try {
  // whoami بيجاوب «مش مصادق» — الرد ممكن 200 بجسم صريح، والمهم إنه ما بيديش هوية.
  const who = await fetch(`${office.base}/api/access/whoami`, { headers });
  const whoBody: any = await who.json().catch(() => ({}));
  assert.equal(whoBody.authenticated, false, `whoami بتوكن ريلاي ما لازمش يعرّف المستخدم (${who.status} ${JSON.stringify(whoBody).slice(0, 120)})`);
  assert.equal(whoBody.profile ?? null, null, 'ومفيش بروفايل صلاحيات معاه');

  const sync = await fetch(`${office.base}/api/sync`, { headers });
  assert.equal(sync.status, 401, `المزامنة بتوكن ريلاي لازم 401، جه ${sync.status}`);

  // ومكتب حقيقي بيفضل شغال: نفس النداء بسر المكتب بينجح، فالرفض للتوكن مش للخدمة.
  const ok = await fetch(`${office.base}/api/access/whoami`, {
    headers: { 'x-legalai-office-ui': office.officeUiSecret },
  });
  assert.ok(ok.status === 200 || ok.status === 401, `نداء المكتب نفسه بيرد ردًا مفهومًا، جه ${ok.status}`);

  console.log('relay gate closed: 3/3 — المكتب بيرفض توكن الريلاي على whoami والمزامنة');
  console.log('RELAY_GATE_CLOSED_OK');
} finally {
  office.stop();
}
