/**
 * سؤال أول فتح: التليفون ده تليفون المدير العام ولا جهاز محامي؟
 *
 * ليه سؤال مش استنتاج: صلاحيات المكتب ممنوع تتحول لتليفون لمجرد إنه ثبّت
 * التطبيق. السؤال بيتسأل مرة واحدة، والإجابة بتتخزن، ومفيش حاجة بتغيّرها
 * لوحدها بعد كده.
 *
 * والقرار ده مش مجرد شاشة: جهاز لسه ما اتحطش فيه إجابة بيفضل على مخزنه
 * الفاضي، ومابيسحبش بيانات أي مكتب (شوف officeLink.ts).
 */
import { isAppRole } from './appRole';

export interface FirstRunRoleFacts {
  /** نسخة سطح المكتب: هي المكتب، مفيش سؤال. */
  shellIsOfficeDesktop: boolean;
  /** الدور المحفوظ من إجابة سابقة أو من ترحيل جهاز موجود. */
  storedRole: string | null;
  /** الجهاز متفعّل بتوكن ربط: هو جهاز مكتب بالفعل. */
  hasPairingToken: boolean;
  /** عليه بروفايل من المكتب: جهاز كان مربوط قبل الترحيل. */
  hasCachedProfile: boolean;
}

/**
 * السؤال بيتعرض بس لو مفيش أي دليل على هوية الجهاز: مفيش دور محفوظ، مفيش
 * توكن ربط، مفيش بروفايل، ومش نسخة سطح مكتب. أي واحدة من دول موجودة معناها
 * إن الجهاز اتحسم أمره قبل كده، والسؤال مش هيتسأل تاني.
 */
export function shouldAskFirstRunRole(facts: FirstRunRoleFacts): boolean {
  if (facts.shellIsOfficeDesktop) return false;
  if (isAppRole(facts.storedRole)) return false;
  if (facts.hasPairingToken) return false;
  if (facts.hasCachedProfile) return false;
  return true;
}
