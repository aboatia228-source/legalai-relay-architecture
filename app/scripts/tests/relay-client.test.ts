/**
 * ناحية المحامي: شكل العنوان، واكتمال الربط.
 */
import assert from 'node:assert/strict';
import { normalizeRelayBaseUrl, relayLinkIsComplete } from '../../src/lib/relayClient';

let passed = 0;
const check = (label: string, fn: () => void) => { fn(); passed += 1; console.log(`PASS  ${label}`); };

check('العنوان بياخد http:// لو ناقص، والشرطة الزيادة بتتشال', () => {
  assert.equal(normalizeRelayBaseUrl('192.168.1.7:8099'), 'http://192.168.1.7:8099');
  assert.equal(normalizeRelayBaseUrl('http://192.168.1.7:8099/'), 'http://192.168.1.7:8099');
  assert.equal(normalizeRelayBaseUrl(' https://gm.local:8099 '), 'https://gm.local:8099');
});

check('عنوان فاضي بيفضل فاضي — مش بنخترع عنوان', () => {
  assert.equal(normalizeRelayBaseUrl(''), '');
  assert.equal(normalizeRelayBaseUrl(null), '');
});

check('الربط كامل لما فيه عنوان وتوكن بس', () => {
  assert.equal(relayLinkIsComplete({ address: 'http://a:8099', token: 't' }), true);
  assert.equal(relayLinkIsComplete({ address: 'http://a:8099' }), false);
  assert.equal(relayLinkIsComplete({ token: 't' }), false);
  assert.equal(relayLinkIsComplete(null), false);
});

console.log(`relay client: ${passed} checks passed`);
console.log('RELAY_CLIENT_OK');
