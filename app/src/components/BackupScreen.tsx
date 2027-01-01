import type { ChangeEvent } from 'react';
import { OldJsonImportPanel } from './FullBackupPanel';
import { JsonBackupCard } from './JsonBackupCard';

/**
 * شاشة النسخ الاحتياطي: النسخة السريعة (JSON) واسترجاع نسخة قديمة.
 * النسخة الكاملة المشفرة (.laip) اتشالت بقرار صاحب المكتب — مش عايز نظام
 * نسخ احتياطي كامل، عايز يسترجع نسخه القديمة بس.
 */
export function BackupScreen({ onNotify, jsonBackup }: {
  onNotify?: (message: string) => void;
  jsonBackup?: {
    onBeforeCreateBackup?: () => Promise<unknown> | unknown;
    onExport?: () => void;
    onImport?: (event: ChangeEvent<HTMLInputElement>) => void;
  };
}) {
  const backupApi = window.hostApi?.platform === 'win32' ? window.hostApi.backup : undefined;
  return <section id="backup-screen" className="p-4 liquid-glass liquid-glass-card app-card rounded-2xl space-y-3 border border-slate-200/70 dark:border-white/10 shadow-xl">
    <h3 className="text-sm font-bold text-slate-100">النسخ الاحتياطي واسترجاع نسخة قديمة</h3>
    <p className="text-xs text-slate-500 dark:text-slate-300">تعمل نسخة سريعة، تشوف آخر نسخة راحت فين وامتى وحجمها، وتسترجع نسخة قديمة من ملف JSON.</p>
    <JsonBackupCard {...(jsonBackup || {})} onNotify={onNotify} />
    {backupApi ? <OldJsonImportPanel api={backupApi} /> : null}
  </section>;
}
