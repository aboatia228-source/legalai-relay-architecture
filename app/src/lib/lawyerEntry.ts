/**
 * بوابة جهاز المحامي: طريقتين للدخول، وكل واحدة مستقلة عن التانية.
 *
 * - «اربط بتليفون المدير العام»: العنوان + الكود، والمحامي بيدخل على مخزنه هو.
 * - «اربط بجهاز المكتب»: زي ما كان بالظبط.
 *
 * القاعدة اللي ممنوع تتكسر: الجهاز اللي ما اتربطش بأي طريقة بيفضل على مخزنه
 * الفاضي، وما بيسحبش أي بيانات من أي مكتب. والقرار هنا دالة نقية عشان
 * الاختبار يمسكه.
 */
import { relayLinkIsComplete, type RelayLink } from './relayClient';

export type LawyerEntryPath = 'relay' | 'office';

export interface LawyerEntryFacts {
  /** على جهاز محامي (مش نسخة مكتب ولا تليفون مدير عام)؟ */
  isLawyerDevice: boolean;
  /** فيه ربط كامل بتليفون المدير العام على الجهاز؟ */
  relayLink: Partial<RelayLink> | null;
  /** فيه بروفايل مكتب مخزّن (يعني اتربط بالمكتب قبل كده)؟ */
  hasOfficeProfile: boolean;
}

export interface LawyerEntryDecision {
  /** يدخل البرنامج على طول؟ (مربوط بأي طريقة) */
  entersApp: boolean;
  /** يعرض البوابة بخيارين؟ */
  showsGate: boolean;
  /** الطريقة اللي اتفتح بيها، لو دخل. */
  openedWith: LawyerEntryPath | null;
}

export function decideLawyerEntry(facts: LawyerEntryFacts): LawyerEntryDecision {
  if (!facts.isLawyerDevice) {
    return { entersApp: false, showsGate: false, openedWith: null };
  }
  const hasRelay = relayLinkIsComplete(facts.relayLink);
  if (hasRelay) return { entersApp: true, showsGate: false, openedWith: 'relay' };
  if (facts.hasOfficeProfile) return { entersApp: true, showsGate: false, openedWith: 'office' };
  // مش مربوط بأي طريقة: البوابة بخيارين، والمخزن فاضي وبيفضل فاضي.
  return { entersApp: false, showsGate: true, openedWith: null };
}

/** بروفايل محلي للمحامي اللي داخل بربط تليفون المدير العام. */
export function relayLawyerProfile(link: RelayLink): {
  uid: string;
  email: string;
  displayName: string;
  role: 'assistant_lawyer';
  branchId: string;
  disabled: boolean;
} {
  return {
    uid: `relay-${String(link.deviceId || 'device')}`,
    email: '',
    displayName: link.deviceName || 'محامي',
    role: 'assistant_lawyer',
    branchId: 'main',
    disabled: false,
  };
}
