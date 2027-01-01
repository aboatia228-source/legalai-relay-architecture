declare const __APP_VARIANT_ROLE__: string;

/**
 * دور التطبيق: مين أنا في المنظومة؟
 *
 * - `office_desktop`: نسخة المكتب على الكمبيوتر — مخزنها الهب، ومفيش كاش محلي.
 * - `office_host`: تطبيق المدير العام على التليفون — هو المكتب للمحامين، ومخزنه
 *   على الجهاز نفسه (كاش كامل)، وعنده الفلاتر وقائمة الاعتماد.
 * - `lawyer_device`: تليفون محامي — مخزنه كاش، وبيزامن مع المدير العام.
 *
 * القرار ده بيتاخد مرة واحدة وبيتخزن، ومفيش جهاز موجود بيتغيّر معناه لوحده:
 * نسخة سطح المكتب تفضل مكتب، وأي جهاز مربوط قبل كده يفضل محامي.
 */

export type AppRole = 'office_desktop' | 'office_host' | 'lawyer_device';

export const APP_ROLE_KEY = 'legalai_app_role';

export interface RoleFacts {
  /** نوع القشرة: 'office' لنسخة سطح المكتب، غيره للتليفون */
  shellKind?: string | null;
  /** الدور المحفوظ من فتحة سابقة */
  storedRole?: string | null;
  /** الجهاز مربوط قبل كده كجهاز محامي؟ */
  pairedAsLawyer?: boolean;
  /** اختيار المستخدم في شاشة أول فتح */
  chosenRole?: string | null;
  /**
   * دور التطبيق الافتراضي لما مفيش اختيار ولا دور محفوظ. النسخة اللي
   * بتبني تطبيق المدير العام بتمرر `office_host`، والنسخة القديمة تسيبها
   * فاضية فتقع على «محامي» زي ما كانت.
   */
  defaultRole?: AppRole | null;
}

const ROLES: AppRole[] = ['office_desktop', 'office_host', 'lawyer_device'];

export function isAppRole(value: unknown): value is AppRole {
  return typeof value === 'string' && (ROLES as string[]).includes(value);
}

/**
 * الدور الفعلي من الحقائق. دالة نقية عشان تتختبر من غير متصفح.
 * الترتيب: اختيار المستخدم، فالدور المحفوظ، فقشرة سطح المكتب، فالجهاز المربوط،
 * وأخيرًا محامي (نفس سلوك النسخة الحالية قبل وجود الأدوار).
 */
export function resolveAppRole(facts: RoleFacts): AppRole {
  if (isAppRole(facts.chosenRole)) return facts.chosenRole;
  if (isAppRole(facts.storedRole)) return facts.storedRole;
  if (facts.shellKind === 'office') return 'office_desktop';
  if (isAppRole(facts.defaultRole)) return facts.defaultRole;
  if (facts.pairedAsLawyer) return 'lawyer_device';
  return 'lawyer_device';
}

/** هل الجهاز ده مخزنه محلي كامل (تطبيق المدير العام أو تليفون محامي)؟ */
export function keepsLocalStore(role: AppRole): boolean {
  return role === 'office_host' || role === 'lawyer_device';
}

/** هل الدور ده بيملك صلاحيات المكتب (فلاتر، اعتماد، كل الأقسام)؟ */
export function hasOfficeCapabilities(role: AppRole): boolean {
  return role === 'office_desktop' || role === 'office_host';
}


/**
 * دور النسخة من البناء نفسه. القرار (1 يناير 2027): المنتج نسخة واحدة بتلات
 * تطبيقات — مكتب / مدير عام / محامي — فالدور بييجي مع الحزمة، مش بسؤال
 * أول فتح. `VITE_APP_ROLE` بيتحدد في ووركفلو البناء؛ لو مش متحدد، النسخة
 * بتتصرف زي قبل كده (محامي لحد ما تتربط).
 */
export function variantRoleFromBuild(): AppRole | null {
  try {
    // الثابت اللي بيتحط وقت البناء (vite define) — ده اللي بيتطبع كمان في
    // meta[name=variant-role] عشان يتقاس من الحزمة نفسها.
    const baked = typeof __APP_VARIANT_ROLE__ !== 'undefined' ? __APP_VARIANT_ROLE__ : '';
    if (isAppRole(baked)) return baked;
    const raw = (import.meta as any)?.env?.VITE_APP_ROLE;
    return isAppRole(raw) ? raw : null;
  } catch {
    return null;
  }
}
