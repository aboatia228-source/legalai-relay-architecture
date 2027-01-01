/**
 * وصلة المدير العام بالمكتب: ٩ اختبارات على سيرفر مكتب وهمي حقيقي (HTTP).
 *
 * اللي بنثبته هنا:
 *  - السحب بيفضّي المرآة ويقدّم الكيرسور، والطابور الفاضي ما بيدفعش حاجة.
 *  - تغيير محلي بيتبعت شكل المكتب الصح وبيخرج من الطابور بعد التأكيد.
 *  - المكتب وهو غايب: مفيش ضياع، الطابور بيفضل زي ما هو.
 *  - تعديل محامي والمكتب غايب: بيتسجل بصاحبه، وبيتبعت أول ما المكتب يرجع،
 *    بالترتيب اللي وصل بيه.
 *  - السحب ما بيمسحش تغيير لسه ما اتأكدش.
 *  - إعادة التشغيل: الطابور بيرجع بنفس الترتيب والأرقام.
 *  - التعارض من المكتب بيظهر بسبب، مش بيضيع.
 *  - نفس السجل لو اتغيّر مرتين: دور واحد، ومحتواه الأحدث.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

import { acceptLawyerUpload, createLinkState, pendingCount, queueChange, restoreLinkState, serializeLinkState } from '../src/officeLink.js';
import { createOfficeClient } from '../src/officeClient.js';
import { runOfficeCycle } from '../src/officeSync.js';

/** سيرفر مكتب وهمي: بيحفظ اللي اتدفع وبيخدم سحب بكيرسور. */
async function startFakeOffice() {
  const state = { posts: [], clients: [], cases: [], cursor: 0, conflicts: [], rejected: [], refuse: false };
  const server = http.createServer((req, res) => {
    const send = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    if (state.refuse) return send(403, { success: false, error: 'OFFICE_REFUSED_TEST' });
    if (req.method === 'GET' && req.url.startsWith('/api/sync')) {
      const since = Number(new URL(req.url, 'http://x').searchParams.get('since') || 0);
      const fresh = state.cursor > since;
      return send(200, {
        success: true,
        clients: fresh ? state.clients : [],
        cases: fresh ? state.cases : [],
        cursor: String(state.cursor),
      });
    }
    if (req.method === 'POST' && req.url.startsWith('/api/sync')) {
      let raw = '';
      req.on('data', (chunk) => { raw += chunk; });
      req.on('end', () => {
        const body = JSON.parse(raw || '{}');
        state.posts.push(body);
        state.cursor += 1;
        send(200, { success: true, applied: 1, conflicts: state.conflicts, rejected: state.rejected });
      });
      return;
    }
    send(404, { success: false, error: 'NOT_FOUND' });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  return { server, state, baseUrl: `http://127.0.0.1:${port}` };
}

const clientFor = (baseUrl) => createOfficeClient({ baseUrl, deviceId: 'dev-gm', token: 'tok', channel: 'general_manager' });

test('السحب بيفضّي المرآة ويقدّم الكيرسور', async () => {
  const office = await startFakeOffice();
  try {
    office.state.clients = [{ id: 'c1', fullName: 'موكل من المكتب' }];
    office.state.cursor = 5;
    const result = await runOfficeCycle({ state: createLinkState(), client: clientFor(office.baseUrl) });
    assert.equal(result.error, null);
    assert.equal(result.apply.length, 1);
    assert.equal(result.apply[0].collection, 'clients');
    assert.equal(result.state.officeCursor, '5');
  } finally {
    office.server.close();
  }
});

test('تغيير محلي بيتبعت بشكل المكتب وبيخرج من الطابور', async () => {
  const office = await startFakeOffice();
  try {
    let state = queueChange(createLinkState(), { collection: 'clients', record: { id: 'c9', fullName: 'موكل جديد' }, originDeviceId: 'dev-gm' });
    assert.equal(pendingCount(state), 1);
    const result = await runOfficeCycle({ state, client: clientFor(office.baseUrl) });
    assert.equal(result.error, null);
    assert.equal(result.pushed, 1);
    assert.equal(pendingCount(result.state), 0);
    const body = office.state.posts[0];
    assert.equal(body.clients[0].id, 'c9');
    assert.equal(typeof body.updated_at, 'string');
    assert.deepEqual(body.deletedIds, {});
  } finally {
    office.server.close();
  }
});

test('المكتب غايب: مفيش ضياع والطابور بيفضل', async () => {
  const office = await startFakeOffice();
  const baseUrl = office.baseUrl;
  office.server.close();
  await new Promise((resolve) => setTimeout(resolve, 30));
  const state = queueChange(createLinkState(), { collection: 'cases', record: { id: 'k1', caseNo: '1' } });
  const result = await runOfficeCycle({ state, client: clientFor(baseUrl) });
  assert.equal(result.error.code, 'OFFICE_UNREACHABLE');
  assert.equal(pendingCount(result.state), 1);
  assert.equal(result.state.lastError, 'OFFICE_UNREACHABLE');
});

test('تعديل محامي والمكتب غايب: بيتسجل بصاحبه وبيتبعت أول ما المكتب يرجع', async () => {
  const office = await startFakeOffice();
  try {
    let state = acceptLawyerUpload(createLinkState(), {
      collection: 'sessions',
      record: { id: 's1', date: '2027-01-02' },
      originDeviceId: 'dev-lawyer-1',
    });
    assert.equal(state.pendingOffice[0].originDeviceId, 'dev-lawyer-1');
    const result = await runOfficeCycle({ state, client: clientFor(office.baseUrl) });
    assert.equal(result.pushed, 1);
    assert.equal(office.state.posts[0].sessions[0].id, 's1');
    assert.equal(pendingCount(result.state), 0);
  } finally {
    office.server.close();
  }
});

test('الترتيب: اللي وصل الأول بيتدفع الأول', async () => {
  const office = await startFakeOffice();
  try {
    let state = createLinkState();
    state = acceptLawyerUpload(state, { collection: 'clients', record: { id: 'a' }, originDeviceId: 'dev-lawyer-1' });
    state = queueChange(state, { collection: 'clients', record: { id: 'b' }, originDeviceId: 'dev-gm' });
    state = acceptLawyerUpload(state, { collection: 'clients', record: { id: 'c' }, originDeviceId: 'dev-lawyer-2' });
    const result = await runOfficeCycle({ state, client: clientFor(office.baseUrl) });
    assert.deepEqual(office.state.posts[0].clients.map((row) => row.id), ['a', 'b', 'c']);
    assert.equal(result.pushed, 3);
  } finally {
    office.server.close();
  }
});

test('السحب ما بيمسحش تغيير لسه ما اتأكدش', async () => {
  const office = await startFakeOffice();
  try {
    // عندنا تعديل محلي على c1، والمكتب عنده نسخة قديمة منه.
    office.state.clients = [{ id: 'c1', fullName: 'نسخة المكتب القديمة' }];
    office.state.cursor = 7;
    office.state.refuse = true; // الدفع هيفشل، فالسجل بيفضل في الطابور
    let state = queueChange(createLinkState(), { collection: 'clients', record: { id: 'c1', fullName: 'نسختنا' } });
    const failed = await runOfficeCycle({ state, client: clientFor(office.baseUrl) });
    assert.equal(failed.error.code, 'OFFICE_REFUSED');
    assert.equal(pendingCount(failed.state), 1);

    // دلوقتي بنسحب بس: سجل c1 لازم يتخطى، وغيره يتطبق.
    office.state.refuse = false;
    office.state.clients = [{ id: 'c1', fullName: 'نسخة المكتب القديمة' }, { id: 'c2', fullName: 'موكل تاني' }];
    const client = createOfficeClient({ baseUrl: office.baseUrl, deviceId: 'dev-gm', token: 'tok' });
    const pulled = await client.pull(failed.state.officeCursor);
    assert.equal(pulled.ok, true);
    const { applyOfficeDelta } = await import('../src/officeLink.js');
    const delta = applyOfficeDelta(failed.state, { collections: { clients: pulled.data.clients }, cursor: pulled.cursor });
    assert.equal(delta.skipped, 1);
    assert.deepEqual(delta.apply.map((item) => item.record.id), ['c2']);
  } finally {
    office.server.close();
  }
});

test('إعادة التشغيل: الطابور بيرجع بنفس الترتيب والأرقام', async () => {
  let state = createLinkState();
  state = acceptLawyerUpload(state, { collection: 'clients', record: { id: 'x' }, originDeviceId: 'dev-lawyer-1' });
  state = queueChange(state, { collection: 'cases', record: { id: 'y' } });
  const restored = restoreLinkState(serializeLinkState(state));
  assert.deepEqual(restored.pendingOffice.map((item) => item.seq), state.pendingOffice.map((item) => item.seq));
  assert.deepEqual(restored.pendingOffice.map((item) => item.id), ['x', 'y']);
  assert.equal(restored.nextSeq, state.nextSeq);
  assert.equal(restoreLinkState('مش JSON').pendingOffice.length, 0);
});

test('التعارض من المكتب بيظهر بسببه', async () => {
  const office = await startFakeOffice();
  try {
    office.state.conflicts = [{ collection: 'clients', id: 'c5', reason: 'not-permitted' }];
    let state = queueChange(createLinkState(), { collection: 'clients', record: { id: 'c5' } });
    const result = await runOfficeCycle({ state, client: clientFor(office.baseUrl) });
    assert.equal(result.conflicts.length, 1);
    assert.equal(result.conflicts[0].id, 'c5');
    assert.equal(result.conflicts[0].reason, 'not-permitted');
    assert.equal(pendingCount(result.state), 0);
  } finally {
    office.server.close();
  }
});

test('نفس السجل مرتين: دور واحد ومحتواه الأحدث', () => {
  let state = queueChange(createLinkState(), { collection: 'clients', record: { id: 'c1', fullName: 'الأول' } });
  const firstSeq = state.pendingOffice[0].seq;
  state = queueChange(state, { collection: 'clients', record: { id: 'c1', fullName: 'التاني' } });
  assert.equal(state.pendingOffice.length, 1);
  assert.equal(state.pendingOffice[0].seq, firstSeq);
  assert.equal(state.pendingOffice[0].record.fullName, 'التاني');
});

test('الرفض الصريح من المكتب بيفضل في الطابور ويعيد المحاولة', async () => {
  const office = await startFakeOffice();
  try {
    office.state.rejected = [{ collection: 'clients', id: 'c7' }];
    const state = queueChange(createLinkState(), { collection: 'clients', record: { id: 'c7' } });
    const result = await runOfficeCycle({ state, client: clientFor(office.baseUrl) });
    assert.equal(result.pushed, 0);
    assert.equal(pendingCount(result.state), 1);
    assert.equal(result.state.pendingOffice[0].id, 'c7');
  } finally {
    office.server.close();
  }
});

test('العميل بيبعت هوية الجهاز زي ما المكتب بيتوقعها', async () => {
  const office = await startFakeOffice();
  try {
    let seen = null;
    const wrapped = (url, init) => {
      seen = { url: String(url), headers: init.headers };
      return fetch(url, init);
    };
    const client = createOfficeClient({ baseUrl: office.baseUrl, deviceId: 'dev-gm-9', token: 'tok-1', channel: 'general_manager', fetchImpl: wrapped });
    await client.pull('12');
    assert.match(seen.url, /\/api\/sync\?since=12$/);
    assert.equal(seen.headers['x-legalai-device-id'], 'dev-gm-9');
    assert.equal(seen.headers['x-device-id'], 'dev-gm-9');
    assert.equal(seen.headers.Authorization, 'Bearer tok-1');
    assert.equal(seen.headers['x-legalai-channel'], 'general_manager');
  } finally {
    office.server.close();
  }
});
