import { useState } from 'react';
import { withCeiling } from '../lib/withCeiling';
import { formatWhen as when, formatNumber } from '../lib/format';

/**
 * استرجاع نسخ البرنامج القديمة (JSON) — المسار الوحيد للاسترجاع في البرنامج.
 *
 * النسخة الكاملة المشفرة (.laip) اتشالت بقرار صاحب المكتب: مش عايز نظام نسخ
 * احتياطي كامل، عايز يسترجع نسخه القديمة بس. اللي فضل هنا:
 *  - اختيار ملف JSON قديم (تصدير LegalAIPro أو نسخة legalai-mesh-backup-v1).
 *  - إضافة سجلاته للمكتب الحالي، مش استبدال.
 *  - عدّ لكل مجموعة بيتقاس من المخزن على القرص بعد الكتابة، مش من الملف.
 *  - نسخة أمان `store-before-import-<time>.json` جنب المخزن قبل أي كتابة.
 */

/** نسخ البرنامج القديمة (JSON): عدّ لكل مجموعة بيتقاس من المخزن بعد الكتابة. */
type ImportedReport = {
  format?: string; file?: string; addedTotal?: number; archiveCreatedAt?: string; skippedDeleted?: number; keptAt?: string;
  collections?: Record<string, { label: string; before: number; added: number; after: number }>;
};

export type OldJsonImportAPI = {
  importOldBackup?(): Promise<ImportedReport | null>;
};

const card = 'rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3 dark:border-white/10 dark:bg-slate-900';
const cta = 'rounded-lg border border-amber-400/60 bg-amber-100 px-3 py-2 text-xs font-bold text-amber-950 hover:bg-amber-200 disabled:opacity-50 dark:bg-amber-500/15 dark:text-amber-100';
const detail = 'text-xs text-slate-600 dark:text-slate-300';

export function OldJsonImportPanel({ api }: { api: OldJsonImportAPI }) {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [report, setReport] = useState<ImportedReport | null>(null);
  if (!api.importOldBackup) return null;
  return <section id="old-json-import" className={card} dir="rtl">
    <header className="space-y-1">
      <h4 className="font-bold">استرجاع نسخة قديمة</h4>
      <p className={detail}>النسخ اللي اتعملت قبل النسخة دي (ملفات .json زي Legal_Office_Backup أو backup_..._pre_restore). بتتضاف للمكتب الحالي مش بتمسح اللي فيه، والهوية والأجهزة والإعدادات مش بتتستورد منها.</p>
    </header>
    <button type="button" className={cta} disabled={busy}
      onClick={async () => {
        setBusy(true); setFeedback(''); setReport(null);
        try {
          const result = await withCeiling(api.importOldBackup!(), 180000, 'استيراد النسخة القديمة');
          if (result) setReport(result);
          else setFeedback('مفيش ملف اتختار — مفيش حاجة اتغيّرت.');
        } catch (e) {
          setFeedback(String((e as Error).message).replace(/^Error invoking remote method [^:]*: (Error: )?/, ''));
        } finally { setBusy(false); }
      }}>
      {busy ? 'بنستورد…' : 'اختار نسخة قديمة (JSON)'}
    </button>
    {feedback && <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-2 text-xs text-red-900 dark:border-red-400/40 dark:bg-red-500/10 dark:text-red-200">{feedback}</p>}
    {report && <div className="space-y-1 rounded-lg border border-emerald-300 bg-emerald-50 p-2 text-xs text-emerald-950 dark:border-emerald-400/40 dark:bg-emerald-500/10 dark:text-emerald-100">
      <p className="font-semibold">الاستيراد تم واتعدّ من المخزن: اتضاف {formatNumber(report.addedTotal || 0)} سجل.</p>
      {report.file ? <p><bdi>{report.file}</bdi>{report.archiveCreatedAt ? ` · ${when(report.archiveCreatedAt)}` : ''}</p> : null}
      {Object.entries(report.collections || {}).map(([key, row]) => (
        <p key={key}>{row.label}: كان {formatNumber(row.before)} · اتضاف {formatNumber(row.added)} · بقى {formatNumber(row.after)}</p>
      ))}
      {report.skippedDeleted ? <p>سجلات معلّمة كمحذوفة ما اتستوردتش: {formatNumber(report.skippedDeleted)}</p> : null}
      {report.keptAt ? <p>نسخة المكتب قبل الاستيراد: <bdi>{report.keptAt}</bdi> — لو الاستيراد غلط، دي اللي ترجع منها.</p> : null}
    </div>}
  </section>;
}
