/**
 * ناحية المحامي: بيربط على تليفون المدير العام ويرفع عليه.
 *
 * مفيش مكتب هنا خالص. العنوان اللي المحامي بيكتبه هو تليفون المدير العام،
 * وكل النداءات بتروح له هو. لو التليفون مقفول، الرفع يفشل ويقول السبب —
 * ما بيحاولش يلجأ للمكتب في السر.
 */
import { normalizePairingCode } from './relayPairing';

export const RELAY_LINK_KEY = 'legalai_relay_link';

export interface RelayLink {
  address: string;
  token: string;
  deviceId: string;
  deviceName: string;
  role: string;
}

/** عنوان صالح للنداء: بيضيف http:// لو ناقص، وبيشيل أي شرطة زيادة في الآخر. */
export function normalizeRelayBaseUrl(address: string | null | undefined): string {
  const value = String(address || '').trim();
  if (!value) return '';
  const withScheme = /^https?:\/\//i.test(value) ? value : `http://${value}`;
  return withScheme.replace(/\/+$/, '');
}

/** الربط كامل لما يبقى فيه عنوان وتوكن. */
export function relayLinkIsComplete(link: Partial<RelayLink> | null | undefined): boolean {
  return Boolean(String(link?.address || '').trim() && String(link?.token || '').trim());
}

export function readRelayLink(): RelayLink | null {
  try {
    const raw = localStorage.getItem(RELAY_LINK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!relayLinkIsComplete(parsed)) return null;
    return {
      address: String(parsed.address || ''),
      token: String(parsed.token || ''),
      deviceId: String(parsed.deviceId || ''),
      deviceName: String(parsed.deviceName || ''),
      role: String(parsed.role || ''),
    };
  } catch {
    return null;
  }
}

export function writeRelayLink(link: RelayLink | null): void {
  try {
    if (!link) localStorage.removeItem(RELAY_LINK_KEY);
    else localStorage.setItem(RELAY_LINK_KEY, JSON.stringify(link));
  } catch {
    /* التخزين مش متاح: الربط هيضيع مع إعادة التشغيل */
  }
}

export interface PairResult {
  ok: boolean;
  error?: string;
  link?: RelayLink;
}

/** الربط بكود من شاشة المدير العام. */
export async function pairWithGm(input: {
  address: string;
  code: string;
  deviceName: string;
}): Promise<PairResult> {
  const base = normalizeRelayBaseUrl(input.address);
  const code = normalizePairingCode(input.code);
  if (!base) return { ok: false, error: 'اكتب عنوان تليفون المدير العام.' };
  if (!code) return { ok: false, error: 'اكتب كود الربط.' };
  try {
    const response = await fetch(`${base}/api/relay/pair`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code, deviceName: input.deviceName }),
    });
    const body = await response.json().catch(() => null);
    if (!body || body.ok !== true) {
      const reason = String(body?.error || '');
      return {
        ok: false,
        error:
          reason === 'bad_code'
            ? 'الكود مش مطابق. خد الكود الحالي من شاشة المدير العام.'
            : 'تليفون المدير العام رفض الربط.',
      };
    }
    const link: RelayLink = {
      address: base,
      token: String(body.token || ''),
      deviceId: String(body.deviceId || ''),
      deviceName: input.deviceName,
      role: String(body.role || ''),
    };
    writeRelayLink(link);
    return { ok: true, link };
  } catch (error) {
    return { ok: false, error: 'مش قادر أوصل لتليفون المدير العام. اتأكد من العنوان والشبكة.' };
  }
}

export interface UploadResult {
  ok: boolean;
  error?: string;
  id?: string;
}

/** رفع مستند على تليفون المدير العام. */
export async function uploadToGm(input: {
  link: RelayLink;
  fileName: string;
  docType: string;
  mimeType: string;
  dataBase64: string;
}): Promise<UploadResult> {
  const base = normalizeRelayBaseUrl(input.link.address);
  if (!base || !input.link.token) return { ok: false, error: 'مفيش ربط بتليفون المدير العام.' };
  try {
    const response = await fetch(`${base}/api/relay/upload`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${input.link.token}` },
      body: JSON.stringify({
        fileName: input.fileName,
        docType: input.docType,
        mimeType: input.mimeType,
        dataBase64: input.dataBase64,
      }),
    });
    const body = await response.json().catch(() => null);
    if (!body || body.ok !== true) {
      return { ok: false, error: String(body?.error || 'الرفع ما كملش.') };
    }
    return { ok: true, id: String(body.id || '') };
  } catch {
    return { ok: false, error: 'الرفع ما وصلش. اتأكد إن تليفون المدير العام شغال.' };
  }
}
