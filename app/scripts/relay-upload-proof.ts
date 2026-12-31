/**
 * إثبات مسار الكود: نفس الموديولات اللي كارت المحامي بينادي عليها
 * (pairWithGm و buildRelayFileName و uploadToGm) بتشتغل على تليفون المدير
 * العام الحقيقي — من غير واجهة.
 *
 * ده **مسار كود مش إصبع**: بيتشغل من بره التطبيق (على المستضيف) بنفس الكود
 * اللي الكارت بيستخدمه، عشان يبان إن الطرف التاني (السيرفر والحالة) شغال
 * حتى لو الواجهة نفسها ما اتقادتش.
 *
 * الاستخدام:
 *   RELAY_ADDRESS=http://127.0.0.1:18099 RELAY_CODE=ABC-123 \
 *   RELAY_FILE=/tmp/wakeel-9001.pdf RELAY_DOC_TYPE=توكيل \
 *   npx tsx scripts/relay-upload-proof.ts
 */
import { readFileSync } from 'node:fs';
import { pairWithGm, uploadToGm } from '../src/lib/relayClient';
import { buildRelayFileName } from '../src/lib/relayPairing';

const address = process.env.RELAY_ADDRESS || '';
const code = process.env.RELAY_CODE || '';
const filePath = process.env.RELAY_FILE || '';
const docType = process.env.RELAY_DOC_TYPE || 'مستند';

async function main() {
  if (!address || !code || !filePath) {
    console.error('RELAY_ADDRESS و RELAY_CODE و RELAY_FILE مطلوبين');
    process.exit(2);
  }
  const paired = await pairWithGm({ address, code, deviceName: 'إثبات مسار الكود' });
  if (!paired.ok || !paired.link) {
    console.error('الربط فشل:', paired.error);
    process.exit(1);
  }
  console.log('اتربط:', paired.link.deviceId, '— الدور:', paired.link.role);

  const fileName = buildRelayFileName({
    docType,
    date: new Date().toISOString().slice(0, 10),
    extension: 'pdf',
  });
  const dataBase64 = readFileSync(filePath).toString('base64');
  const uploaded = await uploadToGm({
    link: paired.link,
    fileName,
    docType,
    mimeType: 'application/pdf',
    dataBase64,
  });
  if (!uploaded.ok) {
    console.error('الرفع فشل:', uploaded.error);
    process.exit(1);
  }
  console.log('اترفع:', fileName);
  console.log('UPLOAD_PROOF_OK');
}

void main();
