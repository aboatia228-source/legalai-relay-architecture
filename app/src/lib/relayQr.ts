/**
 * كود الربط على شكل QR: تليفون المدير العام بيعرضه، وتليفون المحامي بيقراه
 * بالكاميرا فيربط من مسحة واحدة بدل ما يكتب عنوان وكود.
 *
 * القاعدة اللي الكود ده بيحرسها: الـQR ما بيحملش أكتر من اللي الكود المكتوب
 * بيديه. عنوان، كود، ووقت انتهاء — وبس. مفيش توكن ومفيش مفتاح: التوكن بيتولد
 * في رد الربط نفسه على الشبكة، مش بيتنقل على شاشة.
 *
 * كل الفحص هنا دوال نقية عشان الاختبار يمسك الحالات من غير جهاز: كود منتهي،
 * كود مش بتاعنا، كود ناقص، وكود جواه حاجة زيادة.
 */
import { formatPairingCode, isPairingCodeShape, normalizePairingCode } from './relayPairing';

/** نسخة البروتوكول: أي تغيّر في الشكل بيغيّر الاسم ده. */
export const RELAY_QR_PROTOCOL = 'mohamoun-relay-v1';

/** عمر كود الربط على تليفون المدير العام: عشر دقايق، زي ما الكارت بيقول. */
export const RELAY_CODE_TTL_MS = 10 * 60 * 1000;

export interface RelayQrData {
  /** عنوان تليفون المدير العام زي ما بيتكتب بالإيد: host:port */
  address: string;
  /** الكود بالشكل المقروء: ABC-123 */
  code: string;
  /** وقت الانتهاء ISO — نفس مدة الكود المكتوب، مش أطول. */
  expiresAt: string;
}

export type RelayQrResult =
  | { ok: true; data: RelayQrData; message?: undefined }
  | {
      ok: false;
      error:
        | 'NOT_RELAY_QR'
        | 'UNSUPPORTED_VERSION'
        | 'MISSING_FIELD'
        | 'BAD_CODE_SHAPE'
        | 'EXPIRED'
        | 'TOO_MUCH';
      message: string;
    };

/** المفاتيح المسموحة جوه الـQR — أي مفتاح تاني بيترفض. */
const ALLOWED_KEYS = ['proto', 'address', 'code', 'expiresAt'];

/** المفاتيح اللي لو ظهرت يبقى ده مش كود ربط سليم: أسرار ما تنقلش على شاشة. */
const SECRET_KEYS = ['token', 'secret', 'key', 'password', 'pass', 'auth', 'cookie', 'private'];

const cleanAddress = (value: unknown): string =>
  String(value || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');

/** وقت انتهاء الكود من وقت إصداره. دالة واحدة للطرفين عشان ما يختلفوش. */
export function relayCodeExpiry(codeIssuedAt: number | null | undefined): string {
  const issued = Number(codeIssuedAt || 0);
  if (!Number.isFinite(issued) || issued <= 0) return '';
  return new Date(issued + RELAY_CODE_TTL_MS).toISOString();
}

/** نص الـQR اللي بيتعرض على تليفون المدير العام. */
export function buildRelayQrPayload(input: {
  address: string | null | undefined;
  code: string | null | undefined;
  expiresAt: string | null | undefined;
}): string {
  const address = cleanAddress(input.address);
  const code = formatPairingCode(input.code);
  const expiresAt = String(input.expiresAt || '').trim();
  if (!address) throw new Error('مفيش عنوان للتليفون — الـQR محتاج عنوان المدير العام.');
  if (!isPairingCodeShape(code)) throw new Error('مفيش كود ربط صالح — الـQR محتاج الكود الحالي.');
  if (!expiresAt) throw new Error('مفيش وقت انتهاء — الـQR محتاج مدة الكود.');
  // ترتيب المفاتيح ثابت، والمحتوى هو التلاتة وبس.
  return JSON.stringify({ proto: RELAY_QR_PROTOCOL, address, code, expiresAt });
}

/** قراءة اللي رجع من الكاميرا: كود ربط بتاع تليفون المدير العام ولا لأ. */
export function parseRelayQr(raw: string, options?: { now?: number }): RelayQrResult {
  const text = String(raw || '').trim();
  if (!text) return { ok: false, error: 'NOT_RELAY_QR', message: 'الكاميرا ما رجعتش أي كود.' };
  let payload: any = null;
  try {
    payload = JSON.parse(text);
  } catch {
    return {
      ok: false,
      error: 'NOT_RELAY_QR',
      message: 'اللي اتقرا مش كود ربط من تليفون المدير العام. امسح الكود اللي على شاشته.',
    };
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { ok: false, error: 'NOT_RELAY_QR', message: 'ده مش كود ربط من تليفون المدير العام.' };
  }
  const keys = Object.keys(payload);
  // أولا: أي سر جوه الكود بيترفض قبل أي حاجة تانية.
  const secret = keys.find((key) => SECRET_KEYS.some((word) => key.toLowerCase().includes(word)));
  if (secret) {
    return {
      ok: false,
      error: 'TOO_MUCH',
      message: 'الكود ده جواه بيانات زيادة عن العنوان والكود. ما بنقراهوش: خد الكود من شاشة المدير العام.',
    };
  }
  const extra = keys.filter((key) => !ALLOWED_KEYS.includes(key));
  if (extra.length) {
    return {
      ok: false,
      error: 'TOO_MUCH',
      message: 'الكود ده جواه حقول زيادة على اللي الربط محتاجه. اطلب كود جديد من شاشة المدير العام.',
    };
  }
  if (String(payload.proto || '') !== RELAY_QR_PROTOCOL) {
    return {
      ok: false,
      error: 'UNSUPPORTED_VERSION',
      message: 'كود الربط ده من نسخة تانية من البرنامج. حدّث نسخة التليفون أو خد كود جديد من المدير العام.',
    };
  }
  const address = cleanAddress(payload.address);
  if (!address) {
    return { ok: false, error: 'MISSING_FIELD', message: 'الكود ناقص: مفيش عنوان تليفون المدير العام جواه.' };
  }
  const code = formatPairingCode(payload.code);
  if (!code) {
    return { ok: false, error: 'MISSING_FIELD', message: 'الكود ناقص: مفيش كود ربط جواه.' };
  }
  if (!isPairingCodeShape(normalizePairingCode(code))) {
    return { ok: false, error: 'BAD_CODE_SHAPE', message: 'الكود اللي جوه الـQR مش كود ربط صالح. خد كود جديد من المدير العام.' };
  }
  const expiresAt = String(payload.expiresAt || '').trim();
  const expiryMs = Date.parse(expiresAt);
  if (!expiryMs) {
    return { ok: false, error: 'MISSING_FIELD', message: 'الكود ناقص: مفيش وقت انتهاء جواه.' };
  }
  const now = options?.now ?? Date.now();
  if (expiryMs <= now) {
    return { ok: false, error: 'EXPIRED', message: 'الكود ده انتهت صلاحيته. خد الكود الجديد من شاشة المدير العام.' };
  }
  return { ok: true, data: { address, code, expiresAt } };
}

export interface RelayPairLike {
  ok: boolean;
  error?: string;
  link?: unknown;
}

/**
 * من نص الكاميرا للربط الفعلي. الدالة بتاخد دالة الربط من بره عشان تتختبر
 * من غير شبكة: المسح المنتهي ما بينداش الربط خالص، ورفض الخادم بيطلع رسالة
 * باسمه — مفيش «ولا حاجة حصلت» ساكتة.
 */
export async function pairFromScanText(input: {
  text: string;
  deviceName: string;
  pair: (args: { address: string; code: string; deviceName: string }) => Promise<RelayPairLike>;
  now?: number;
}): Promise<{ ok: true; link: unknown } | { ok: false; message: string }> {
  const parsed = parseRelayQr(input.text, { now: input.now });
  if (!parsed.ok) return { ok: false, message: parsed.message };
  const result = await input.pair({
    address: parsed.data.address,
    code: parsed.data.code,
    deviceName: input.deviceName,
  });
  if (!result.ok || !result.link) {
    return { ok: false, message: result.error || 'تليفون المدير العام رفض الربط.' };
  }
  return { ok: true, link: result.link };
}
