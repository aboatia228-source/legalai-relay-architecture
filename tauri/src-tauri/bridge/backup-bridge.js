/* جسر الاستيراد في الغلاف المكتبي: بيحوّل شاشة «النسخة الاحتياطية» لنداءات
 * الغلاف. الملف ده بيتحقن في الـwebview زي ما هو، ونفس الملف بيتستخدم في اختبار
 * الشاشة، فمفيش منطق مكرر بين اللي بيشتغل واللي بيتقاس.
 *
 * نظام النسخة الكاملة المشفرة (.laip) اتشال بقرار صاحب المكتب. اللي فضل عملية
 * واحدة: استيراد نسخ البرنامج القديمة (JSON) — قراءة الملف وإضافة سجلاته
 * للمخزن. الاستيراد إضافة مش استبدال، والهوية والأجهزة ما بتستوردش.
 *
 * القواعد:
 *  - الملف بيتختار من مربع حوار الغلاف (JSON بس) — الشاشة ما بتكتبش مسار بإيدها.
 *  - الغلاف بيوقف الهب قبل الكتابة، وبعد النجاح الشاشة بتعيد تشغيل البرنامج.
 *  - أي فشل بيرجع رسالة مسمّاة، والشاشة بتعرضها زي ما هي.
 */
(function () {
  if (window.__installLegalaiBackupBridge) return;
  function install(invoke) {
    if (typeof invoke !== 'function') throw new Error('الغلاف مش جاهز');
    const run = async (payload) => {
      const raw = await invoke('backup_job', { job: JSON.stringify(payload) });
      const result = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (!result || result.ok !== true) throw new Error((result && result.error) || 'الاستيراد ما رجعش نتيجة');
      return result;
    };
    return {
      // الشاشة بتنادي الدالة دي؛ بترجع تقرير باللي اتضاف، أو null لو المستخدم قفل مربع الحوار.
      async importOldBackup() {
        const archivePath = String((await invoke('pick_backup_file', { suggested: '' })) || '');
        if (!archivePath) return null;
        const r = await run({ op: 'import-json', archivePath });
        // الهب اتقفل والملفات اتكتبت: إعادة تشغيل عشان الهب الجديد يفتح المخزن المحدّث.
        setTimeout(() => { try { invoke('restart_app'); } catch (e) { /* بيعيد التشغيل */ } }, 1500);
        return (r && r.report) || r.result || { ok: true };
      },
    };
  }
  window.__installLegalaiBackupBridge = install;
})();
