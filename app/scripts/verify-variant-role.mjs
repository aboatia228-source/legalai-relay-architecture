/**
 * بصمة دور النسخة في الحزمة المبنية.
 *
 * المنتج تلات تطبيقات من كود واحد (مكتب / مدير عام / محامي). الملفات بتقول
 * إيه اللي اتكتب في الوركفلو؛ الحزمة بتقول إيه اللي اتبنى فعلًا. الفحص ده
 * بيقرا الحزمة نفسها: مجلد ويب (dist) أو APK — ويطبع VARIANT_ROLE.
 *
 * الاستخدام: node scripts/verify-variant-role.mjs <path> [--expect=office_host]
 */
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const target = args.find((a) => !a.startsWith('--'));
const expectArg = args.find((a) => a.startsWith('--expect='));
const expect = expectArg ? expectArg.slice('--expect='.length) : '';

if (!target) {
  console.log('USAGE: node scripts/verify-variant-role.mjs <dir|apk> [--expect=role]');
  process.exit(2);
}

function htmlFrom(targetPath) {
  if (!fs.existsSync(targetPath)) throw new Error(`مفيش حاجة على المسار ده: ${targetPath}`);
  const stat = fs.statSync(targetPath);
  if (stat.isDirectory()) {
    const idx = path.join(targetPath, 'index.html');
    if (!fs.existsSync(idx)) throw new Error(`مفيش index.html في ${targetPath}`);
    return fs.readFileSync(idx, 'utf8');
  }
  // APK: zip. بنقرا assets/public/index.html بالبايت من غير مكتبات.
  const buf = fs.readFileSync(targetPath);
  const needle = Buffer.from('assets/public/index.html');
  let at = buf.indexOf(needle);
  while (at !== -1) {
    // ابحث عن ترويسة الملف المحلي اللي اسمها ده، وخد المحتوى بعدها
    const headerAt = buf.lastIndexOf(Buffer.from('PK\x03\x04'), at);
    if (headerAt !== -1) {
      const nameLen = buf.readUInt16LE(headerAt + 26);
      const extraLen = buf.readUInt16LE(headerAt + 28);
      const compSize = buf.readUInt32LE(headerAt + 18);
      const method = buf.readUInt16LE(headerAt + 8);
      const dataAt = headerAt + 30 + nameLen + extraLen;
      const data = buf.subarray(dataAt, dataAt + compSize);
      if (method === 0) return data.toString('utf8');
      return require('node:zlib').inflateRawSync(data).toString('utf8');
    }
    at = buf.indexOf(needle, at + 1);
  }
  throw new Error('مفيش assets/public/index.html جوه الـAPK');
}

const html = htmlFrom(target);
const m = html.match(/<meta[^>]+name=["']variant-role["'][^>]*content=["']([^"']*)["']/i);
const role = m ? m[1].trim() : '';
if (!role) {
  console.log(`VARIANT_ROLE= (مفيش بصمة دور في ${target})`);
  process.exit(1);
}
console.log(`VARIANT_ROLE=${role}`);
if (expect && role !== expect) {
  console.log(`VARIANT_ROLE_MISMATCH: اتبنى ${role} والمتوقع ${expect}`);
  process.exit(1);
}
console.log('VARIANT_ROLE_OK');
