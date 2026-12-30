/**
 * اختبارات الطبقة القابلة للفصل: الاسم، الطابور، البوابة، التوكن.
 * مفيش واجهة ولا أندرويد هنا — دي الطبقة اللي هتتنقل للمشروع الرئيسي لو الفكرة نجحت.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { documentFileName, typeFromFileName, labelOf, stampOf } from '../src/documentName.js';
import {
  dueRecords,
  enqueue,
  markDone,
  markFailed,
  markUploading,
  pendingCount,
  restoreQueue,
  serializeQueue,
} from '../src/queue.js';
import { decideAccess, gateRefusal, GATE_CLOSED_CODE } from '../src/gate.js';
import { bearerOf, signToken, verifyToken, TOKEN_EXPIRED, TOKEN_INVALID } from '../src/token.js';

const record = (over = {}) => ({
  id: 'ab12cd34',
  type: 'poa',
  caseNo: '9001',
  client: 'موكل',
  fileName: 'poa__9001__20261230-2215__ab12cd34.pdf',
  sizeBytes: 1200,
  sha256: 'x',
  state: 'waiting',
  attempts: 0,
  nextAttemptAt: 0,
  createdAt: 1,
  updatedAt: 1,
  ...over,
});

test('اسم المستند: نوع وقضية ووقت ومعرّف، وكلهم ASCII', () => {
  const at = new Date(2026, 11, 30, 22, 15);
  const name = documentFileName({ type: 'poa', caseNo: '9001', at, id: 'ab12cd34' });
  assert.equal(name, 'poa__9001__20261230-2215__ab12cd34.pdf');
  assert.equal(typeFromFileName(name), 'poa');
  assert.equal(labelOf('poa'), 'توكيل');
  assert.match(name, /^[\x20-\x7e]+$/);
});

test('اسم المستند: نوع مجهول بيرجع other، ورقم قضية فيه حروف غريبة بيتنضف', () => {
  const name = documentFileName({ type: 'nonsense', caseNo: 'قضية/٩٠٠١ ٢٠٢٦', at: new Date(2026, 0, 2, 3, 4), id: 'zz99' });
  assert.ok(name.startsWith('other__'));
  assert.ok(!name.includes('/'));
  assert.ok(!name.includes(' '));
});

test('الطابور: إضافة مرة واحدة، والعدّاد بيعرف المعلّق', () => {
  let queue = enqueue([], record());
  queue = enqueue(queue, record()); // نفس المعرّف
  assert.equal(queue.length, 1);
  assert.equal(pendingCount(queue), 1);
});

test('الطابور: الرفع والفشل وإعادة المحاولة', () => {
  let queue = enqueue([], record());
  queue = markUploading(queue, 'ab12cd34', 1000);
  assert.equal(queue[0].state, 'uploading');
  queue = markFailed(queue, 'ab12cd34', 'الشبكة قطعت', 2000);
  assert.equal(queue[0].state, 'failed');
  assert.equal(queue[0].attempts, 1);
  assert.equal(queue[0].nextAttemptAt, 2000 + 5000, 'أول إعادة بعد ٥ ثواني');
  assert.equal(pendingCount(queue), 1, 'الفشل مش بيطلّع الملف من الطابور');
  assert.equal(dueRecords(queue, 3000).length, 0, 'لسه مش وقته');
  assert.equal(dueRecords(queue, 8000).length, 1, 'بعد ٥ ثواني بقى وقته');
  queue = markUploading(queue, 'ab12cd34', 8000);
  queue = markDone(queue, 'ab12cd34', 9000);
  assert.equal(queue[0].state, 'done');
  assert.equal(pendingCount(queue), 0);
});

test('الطابور بيعيش بعد إعادة تشغيل الجهاز: اللي كان بيترفع يرجع مستني', () => {
  let queue = enqueue([], record());
  queue = markUploading(queue, 'ab12cd34', 5000);
  const json = serializeQueue(queue);
  const restored = restoreQueue(json);
  assert.equal(restored.length, 1);
  assert.equal(restored[0].state, 'waiting', 'اللي كان بيترفع بيرجع مستني — مفيش دليل إنه وصل');
  assert.equal(restored[0].id, 'ab12cd34');
  // وملف اتشال من الطابور بعد ما خلص ما بيرجعش
  assert.equal(restoreQueue('').length, 0);
  assert.equal(restoreQueue('مش JSON').length, 0);
  assert.equal(restoreQueue('[]').length, 0);
});

test('البوابة: المحامي مرفوض من المكتب وهي مقفولة، والرئيس دايمًا داخل', () => {
  const lawyerToOffice = decideAccess({ role: 'assistant_lawyer', target: 'office', gateOpen: false });
  assert.equal(lawyerToOffice.allowed, false);
  assert.equal(lawyerToOffice.code, GATE_CLOSED_CODE);
  assert.ok(lawyerToOffice.reason.includes('شغلك محفوظ'), 'الرسالة بتطمن المحامي مش بتقول عطل شبكة');

  assert.equal(decideAccess({ role: 'assistant_lawyer', target: 'office', gateOpen: true }).allowed, true);
  assert.equal(decideAccess({ role: 'assistant_lawyer', target: 'gm_phone', gateOpen: false }).allowed, true, 'تليفون الرئيس مفتوح دايمًا');
  assert.equal(decideAccess({ role: 'general_manager', target: 'office', gateOpen: false }).allowed, true);
});

test('رد الرفض ٤٠٣ بكود مسمّى', () => {
  const refusal = gateRefusal({ role: 'assistant_lawyer', target: 'office', gateOpen: false });
  assert.equal(refusal.status, 403);
  assert.equal(refusal.error, GATE_CLOSED_CODE);
  assert.equal(gateRefusal({ role: 'assistant_lawyer', target: 'office', gateOpen: true }), null);
});

test('التوكن: توقيع صحيح بيمشي، والتلاعب والانتهاء بيترفضوا', () => {
  const secret = 's3cret';
  const now = 1_000_000;
  const token = signToken({ deviceId: 'dev_law', role: 'assistant_lawyer', expiresAt: now + 60_000 }, secret);
  assert.deepEqual(verifyToken(token, secret, now), { ok: true, deviceId: 'dev_law', role: 'assistant_lawyer' });
  assert.equal(verifyToken(token, secret, now + 90_000).code, TOKEN_EXPIRED);
  assert.equal(verifyToken(token, 'other-secret', now).code, TOKEN_INVALID);
  const tampered = token.replace(/.$/, 'x');
  assert.equal(verifyToken(tampered, secret, now).code, TOKEN_INVALID);
  assert.equal(verifyToken('', secret, now).code, TOKEN_INVALID);
});

test('قراءة التوكن من الهيدر', () => {
  assert.equal(bearerOf({ authorization: 'Bearer abc.def.ghi' }), 'abc.def.ghi');
  assert.equal(bearerOf({ Authorization: 'bearer  xyz ' }), 'xyz');
  assert.equal(bearerOf({}), '');
});
