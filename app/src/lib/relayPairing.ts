/**
 * كود الربط والعنوان اللي بيتعرضوا على تليفون المدير العام.
 *
 * الكود بيتكتب بإيد المحامي، فالتطبيع (مسافات، حروف صغيرة) جزء من الصح:
 * «abc-123» و«ABC-123» و«ABC123» كلهم نفس الكود. والقاعدة دي في دالة نقية
 * عشان الاختبار يمسكها، مش تفضل عادة في الكود.
 */

/** حروف وأرقام بس، من غير اللي بيتلخبط في الكتابة (0/O و1/I). */
const CODE_ALPHABET = /^[A-HJ-NP-Z2-9]{6}$/;

/** تطبيع اللي المستخدم كتبه: مسافات وشُرَط وحروف صغيرة بتتشال. */
export function normalizePairingCode(input: string | null | undefined): string {
  return String(input || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

/** هل النص ده كود ربط بالشكل الصح؟ (ستة حروف/أرقام من الأبجدية المتاحة) */
export function isPairingCodeShape(input: string | null | undefined): boolean {
  return CODE_ALPHABET.test(normalizePairingCode(input));
}

/** عرض الكود بالشكل المقروء: ABC-123 */
export function formatPairingCode(input: string | null | undefined): string {
  const code = normalizePairingCode(input);
  if (code.length !== 6) return code;
  return `${code.slice(0, 3)}-${code.slice(3)}`;
}

/** عنوان الريلاي اللي المحامي بيكتبه: host:port، أو نص فاضي لو العنوان مش معروف. */
export function formatRelayAddress(address: string | null | undefined): string {
  const value = String(address || '').trim();
  if (!value) return '';
  if (value.includes(':')) return value;
  return `${value}:8099`;
}

/**
 * اسم المستند اللي بيتحفظ بيه على تليفون المدير العام.
 *
 * الاسم بيقول نوع المستند وتاريخه، مش «scan_001»: المدير العام بيدوّر على
 * الورقة بنوعها، والاسم هو أول حاجة بيشوفها.
 */
export function buildRelayFileName(input: {
  docType: string;
  caseNumber?: string;
  date: string;
  extension?: string;
}): string {
  const clean = (value: string) =>
    String(value || '')
      .replace(/[\\/:*?"<>|]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const parts = [clean(input.docType) || 'مستند', clean(input.caseNumber || ''), clean(input.date)].filter(Boolean);
  const extension = (input.extension || 'pdf').replace(/^\./, '');
  return `${parts.join(' - ')}.${extension}`;
}
