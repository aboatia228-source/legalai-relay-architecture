/**
 * بوابة «اتصال المحامين بالمكتب».
 *
 * القاعدة: المحامي بيكلم تليفون الرئيس افتراضيًا. المكتب مسموح له بس لما
 * الرئيس يفتح البوابة. القرار هنا — والسيرفر هو اللي بينفّذه، مش الواجهة.
 */

export const GATE_CLOSED_CODE = 'LAWYER_OFFICE_GATE_CLOSED';

/**
 * @param {{role: 'general_manager'|'assistant_lawyer'|string, target: 'office'|'gm_phone', gateOpen: boolean}} input
 * @returns {{allowed: boolean, code?: string, reason?: string}}
 */
export function decideAccess({ role, target, gateOpen }) {
  // الرئيس بيدخل مكتبه دايمًا، والبوابة مش بتخصّه.
  if (role === 'general_manager') return { allowed: true };
  if (target === 'gm_phone') return { allowed: true };
  if (gateOpen === true) return { allowed: true };
  return {
    allowed: false,
    code: GATE_CLOSED_CODE,
    reason: 'المكتب مش مفتوح لاتصال المحامين دلوقتي. شغلك محفوظ على جهازك وهيتزامن لما الرئيس يفتح الاتصال.',
  };
}

/**
 * رد الرفض كما هو، عشان الشاشة ما تخترعش نص تاني.
 * @param {{role: string, target: 'office'|'gm_phone', gateOpen: boolean}} input
 */
export function gateRefusal(input) {
  const decision = decideAccess(input);
  if (decision.allowed) return null;
  return { status: 403, error: decision.code, message: decision.reason };
}
