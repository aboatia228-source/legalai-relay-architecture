/**
 * قاعدة مقفولة بقرار محمد (19 ديسمبر): المحامي المساعد ما يدخلش الربط والمزامنة
 * ولا النسخ الاحتياطي. وإعدادات المستخدم والواجهة تفضل مفتوحة له (ثيم/تكبير/صوت).
 * القاعدة دي موجودة عشان أي تغيير مستقبلي ما يفتحهمش بصمت.
 */
import { canAccessModule, ALL_MODULES, isModuleHardClosedForRole } from '../../src/auth/roles';

const lawyer = { uid: 'u_law', email: '', displayName: 'محامي', role: 'assistant_lawyer' as const, branchId: 'main' };
const mustBeClosed = ['users-sync', 'mesh-sync', 'backup'];
const mustStayOpen = ['settings'];

let failed = 0;
for (const module of mustBeClosed) {
  const open = canAccessModule(lawyer, module);
  console.log(`${open ? 'FAIL' : 'PASS'}  المحامي المساعد ممنوع من ${module}  (open=${open})`);
  if (open) failed += 1;
}
for (const module of mustStayOpen) {
  const open = canAccessModule(lawyer, module);
  console.log(`${open ? 'PASS' : 'FAIL'}  المحامي المساعد مسموح له ${module}  (open=${open})`);
  if (!open) failed += 1;
}
// المدير لازم يفضل داخل الثلاثة — القاعدة مقفولة على المحامي بس.
for (const module of mustBeClosed) {
  const open = canAccessModule({ ...lawyer, role: 'general_manager' as const }, module);
  console.log(`${open ? 'PASS' : 'FAIL'}  المدير العام لسه داخل ${module}  (open=${open})`);
  if (!open) failed += 1;
}
// الماسح: قرار محمد 1 يناير 2027 «المحامى ملوش مسح». المحامي مالوش مسح خالص،
// ومفيش استثناء حساب يفتحهوله، والمكتب/المدير لسه بيستخدمه.
{
  const lawyerCanScan = canAccessModule(lawyer, 'case-document-scanner');
  console.log(`${lawyerCanScan ? 'FAIL' : 'PASS'}  المحامي مالوش ماسح مستندات  (open=${lawyerCanScan})`);
  if (lawyerCanScan) failed += 1;
  const override = canAccessModule({ ...lawyer, modules: ['case-document-scanner', 'cases'] }, 'case-document-scanner');
  console.log(`${override ? 'FAIL' : 'PASS'}  استثناء الحساب ما بيفتحش الماسح للمحامي  (open=${override})`);
  if (override) failed += 1;
  const managerCanScan = canAccessModule({ ...lawyer, role: 'general_manager' as const }, 'case-document-scanner');
  console.log(`${managerCanScan ? 'PASS' : 'FAIL'}  المدير العام لسه بيستخدم الماسح  (open=${managerCanScan})`);
  if (!managerCanScan) failed += 1;
  const hardClosed = isModuleHardClosedForRole('assistant_lawyer', 'case-document-scanner');
  console.log(`${hardClosed ? 'PASS' : 'FAIL'}  الماسح مقفول قفلة نهائية على المحامي  (hardClosed=${hardClosed})`);
  if (!hardClosed) failed += 1;
}

console.log('MODULES=' + ALL_MODULES.length);
console.log(failed === 0 ? 'ROLE_ACCESS_RULES_OK' : `ROLE_ACCESS_RULES_FAILED ${failed}`);
process.exit(failed === 0 ? 0 : 1);
