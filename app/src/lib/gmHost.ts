/**
 * تطبيق المدير العام: هو المكتب بالنسبة للمحامين، ومخزنه على الجهاز نفسه.
 *
 * معناها إنه مابيستناش مكتب يثبت هويته: هو بيبدأ مديراً عاماً بصلاحيات كاملة،
 * والسجلات اللي بيكتبها هي الأصل. أي جهاز محامي بيتحقق من عنده، مش العكس.
 */
import { DEFAULT_BRANCH_ID, type RoleProfile } from '../auth/roles';

/** معرّف ثابت لصاحب الجهاز: مش حساب مستخدم على هب، هو الجهاز نفسه. */
export const GM_HOST_UID = 'gm-host';

/**
 * ملف المدير العام المحلي. الصلاحية كاملة لأن الجهاز ده هو المكتب، والفرع
 * الافتراضي هو نفسه في كل تثبيت لحد ما الفروع تتعمل.
 */
export function gmHostProfile(): RoleProfile {
  return {
    uid: GM_HOST_UID,
    email: '',
    displayName: 'المدير العام',
    role: 'general_manager',
    branchId: DEFAULT_BRANCH_ID,
    disabled: false,
  };
}

/** هل الملف ده هو ملف المدير العام المحلي (مش حساب حقيقي على هب)؟ */
export function isGmHostProfile(profile: { uid?: string } | null | undefined): boolean {
  return String(profile?.uid || '') === GM_HOST_UID;
}
