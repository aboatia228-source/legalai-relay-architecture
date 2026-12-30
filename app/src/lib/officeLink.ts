/**
 * مين مسموح له يكلّم مكتب؟
 *
 * القاعدة اللي البوابة بتقيسها: جهاز مش متفعّل (مفيش توكن ربط) بيفتح على
 * مخزنه هو وبس — مابيسحبش ولا يدفع أي بيانات مكتب. ده اللي بيمنع أي تليفون
 * ياخد صلاحيات المكتب من غير قرار صريح، وأهم من أي سؤال في شاشة أول فتح.
 *
 * دالة نقية عشان القاعدة تتختبر لوحدها، مش تتستنتج من سلوك خطاف.
 */
export interface OfficeLinkFacts {
  /** قشرة سطح المكتب: مخزنها الهب نفسه. */
  isDesktopShell: boolean;
  /** قشرة تليفون (Capacitor). */
  isNativeShell: boolean;
  /** الجهاز متفعّل بتوكن ربط من المكتب. */
  hasPairingToken: boolean;
}

export type OfficeLink = 'office' | 'local';

export function resolveOfficeLink(facts: OfficeLinkFacts): OfficeLink {
  if (facts.isDesktopShell) return 'office';
  if (facts.isNativeShell) return facts.hasPairingToken ? 'office' : 'local';
  // متصفح: السلوك زي ما هو — العنوان المتخزّن هو اللي بيحدد، والفشل بيسكت.
  return 'office';
}

/** جهاز تليفون مش متفعّل: يشتغل محلياً، ومفيش نداءات مكتب ولا رسائل خطأ. */
export function isUnpairedNativeDevice(facts: OfficeLinkFacts): boolean {
  return resolveOfficeLink(facts) === 'local';
}
