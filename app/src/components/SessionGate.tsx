import React from 'react';
import { Scale, ShieldCheck, AlertTriangle, Loader2, Copy, Check, RefreshCw, RotateCcw } from 'lucide-react';
import type { SessionController } from '../auth/session';
import { ensureDeviceId, readHubIdentity } from '../auth/hubClient';
import { machineNameOf } from '../lib/deviceIdentity';
import {
  getHubBaseUrl,
  isExplicitDeviceRuntime,
  isGmHostMode,
  isNativeShell,
  isOfficeHostEdition,
  readStoredAppRole,
  storeAppRole,
} from '../lib/hubEndpoint';
import { readLiveProfile } from '../auth/session';
import { shouldAskFirstRunRole } from '../lib/firstRunRole';
import { bootLog } from '../lib/bootLog';
import { APP_VERSION } from '../lib/appVersion';
import { DevicePairingScreen } from './DevicePairingScreen';
import { LawyerEntryGate } from './LawyerEntryGate';
import { PairingForm } from './PairingForm';

interface Props {
  session: SessionController;
}

/**
 * عدّاد الانتظار على شاشة «جهاز المكتب بيفتح».
 *
 * الإقلاع البارد (نافذة + ويب فيو + تحميل الواجهة + فحص الهوية) ممكن ياخد
 * ثواني طويلة، والشاشة كانت بتفضل ساكنة بنفس النص بالضبط — فالمستخدم
 * بيصوّرها ويقول «واقفة». العدّاد بيوري إن الوقت بيمر، وإن البرنامج بيعيد
 * المحاولة لوحده، ومش بيوعد بوقت مش مضمون.
 */
const SLOW_AFTER_SECONDS = 20;
const OfficeStartingNote: React.FC<{ attempts: number }> = ({ attempts }) => {
  const [seconds, setSeconds] = React.useState(0);
  React.useEffect(() => {
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <div className="space-y-1 rounded-xl border border-slate-200/60 p-2 text-[10px] text-slate-600 dark:border-white/10 dark:text-slate-300">
      <p>
        مستني من <span className="font-mono tabular-nums" dir="ltr">{seconds}</span> ثانية
        {attempts > 0 ? ` · إعادة محاولة رقم ${attempts}` : ' · أول محاولة'}
      </p>
      {seconds >= SLOW_AFTER_SECONDS && (
        <p className="font-semibold text-amber-800 dark:text-amber-300">
          الفتح بياخد وقت أطول من المعتاد — البرنامج لسه بيحاول، مش واقف. سيب الشاشة مفتوحة، ولو عدّى دقيقتين اضغط «إعادة المحاولة» أو ابعت التقرير من الزرار اللي تحت.
        </p>
      )}
    </div>
  );
};

/**
 * بوابة الدخول. لا حساب بريد ولا جوجل ولا Firebase:
 * - الهاتف أو جهاز الفرع: يمسح رمز الربط من جهاز المكتب (أو يكتب الكود) فيدخل مباشرة.
 * - جهاز المكتب نفسه: يربط متصفحه المحلي بالمدير العام بضغطة واحدة من نفس الجهاز.
 */
export const SessionGate: React.FC<Props> = ({ session }) => {
  const { state, busy } = session;
  const [copied, setCopied] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [showPairing, setShowPairing] = React.useState(false);

  // سؤال أول فتح: بيتسأل مرة واحدة على التثبيت الجديد، والإجابة بتتخزن.
  // ده مش زرار تبديل — القرار بيتاخد عند التثبيت وبس، وبعد كده الجهاز بيحترمه.
  const roleQuestion = React.useMemo(
    () =>
      shouldAskFirstRunRole({
        shellIsOfficeDesktop: isOfficeHostEdition(),
        storedRole: readStoredAppRole(),
        hasPairingToken: Boolean(readHubIdentity()?.token),
        hasCachedProfile: Boolean(readLiveProfile()),
      }),
    []
  );
  const [roleAnswering, setRoleAnswering] = React.useState(false);
  React.useEffect(() => {
    if (roleQuestion) bootLog('role-ask-shown');
  }, [roleQuestion]);
  const answerRole = (role: 'office_host' | 'lawyer_device') => {
    setRoleAnswering(true);
    storeAppRole(role);
    bootLog(role === 'office_host' ? 'role-answer-gm' : 'role-answer-device');
    window.location.reload();
  };

  const run = async (action: () => Promise<void>) => {
    setError(null);
    try {
      await action();
    } catch (err: any) {
      setError(err?.message || 'تعذر إتمام العملية.');
    }
  };

  const deviceId = ensureDeviceId();
  // اسم الجهاز تسمية للعرض جنب المعرّف (زي DESKTOP-58HOGBN) — المعرّف نفسه هو
  // الثابت، والاسم بيتغيّر لو المستخدم غيّر اسم الجهاز. مش بديل عن المعرّف.
  const machineName = machineNameOf();
  // الربط بينجح والتوكن بيتحفظ، ولو التحقق بعده فشل المستخدم لازم يعرف ليه —
  // إعادة تحميل واحدة، وبعدها سبب مكتوب بدل حلقة صامتة.
  const [pairStuck, setPairStuck] = React.useState<string>('');
  // شجرة المكتب: مفيش نسخة تانية ومفيش ربط بجهاز مكتب — الجهاز ده هو المكتب.
  // الهوية الصريحة (appRuntime.kind) لها الأولوية: 'office' مكتب، و'device' ليس مكتباً أبداً.
  // تطبيق المدير العام هو المكتب كمان: ما يشوفش بوابة أجهزة ولا خانات ربط.
  const isOfficePc = isOfficeHostEdition() || isGmHostMode() || (!isExplicitDeviceRuntime() && !isNativeShell() && !getHubBaseUrl());

  /** Clears a stale service worker + caches, then reloads: the usual fix for a
   *  browser that is still showing an older shell than the hub it talks to. */
  const repairAndReload = async () => {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((reg) => reg.unregister()));
      }
      if (typeof caches !== 'undefined') {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
      }
    } catch {
      /* best effort */
    }
    window.location.reload();
  };

  // مفيش إنشاء حساب تلقائي. المكتب بيتكلم باسم نفسه من غير أي حساب، وأي حساب
  // مدير عام بيتعمل لازم يكون طلب من إنسان وباسم واضح على الشاشة.

  const copyDeviceId = async () => {
    try {
      await navigator.clipboard.writeText(deviceId || '');
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard is optional */
    }
  };

  // قاعدة صلبة: نسخة المكتب ما بتعرضش شاشة ربط عميل أبداً — مهما كانت حالة
  // الجلسة. هي المكتب، فبتجهّز نفسها مديراً عاماً.
  // عنوان البطاقة: السؤال الأول ما يلبسش عنوان «دخول الأجهزة»، لأن الشاشة
  // دي مش بوابة ربط — هي سؤال هوية الجهاز قبل أي بوابة.
  const card = (children: React.ReactNode, header?: { title: string; subtitle: string }) => (
    <div
      className="h-[100dvh] w-full overflow-y-auto flex bg-[color:var(--app-bg)] text-slate-100 p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
      dir="rtl"
    >
      <div className="m-auto shrink-0 w-full max-w-lg liquid-glass liquid-glass-card app-card rounded-2xl border border-slate-200/70 dark:border-white/10 shadow-2xl p-5 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl flex items-center justify-center bg-amber-500/15 border border-amber-400/30 text-amber-400">
            <Scale className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-base font-black text-slate-100">
              {header?.title || (isOfficePc ? 'Legal AI Pro — جهاز المكتب' : 'Legal AI Pro — دخول الأجهزة')}
            </h1>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {header?.subtitle || (isOfficePc ? 'جهاز المكتب — سلطة الصلاحيات' : 'الدخول بمسح رمز الربط من جهاز المكتب')}
              <span className="text-slate-600 dark:text-slate-400" dir="ltr"> · {APP_VERSION}</span>
            </p>
          </div>
        </div>
        {children}
        {error && (
          <div className="flex items-start gap-2 text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl p-3">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </div>
    </div>
  );

  if (roleQuestion) {
    return card(
      <div className="space-y-4" data-role-question="1">
        <p className="text-[11px] leading-relaxed text-slate-300">
          السؤال بيتسأل مرة واحدة عند التثبيت، والإجابة بتتحفظ على الجهاز. مفيش حاجة هتغيّرها لوحدها بعد كده.
        </p>
        <button
          type="button"
          data-role-choice="gm"
          disabled={roleAnswering}
          onClick={() => answerRole('office_host')}
          className="w-full rounded-xl bg-amber-500 px-4 py-3 text-right text-xs font-bold text-slate-950 shadow-lg shadow-amber-500/20 hover:bg-amber-400 disabled:opacity-60"
        >
          <span className="block">تليفون المدير العام</span>
          <span className="mt-0.5 block text-[10px] font-semibold text-slate-900/80">
            هو المكتب بالنسبة للمحامين، وبيشتغل ببياناته على الجهاز نفسه.
          </span>
        </button>
        <button
          type="button"
          data-role-choice="device"
          disabled={roleAnswering}
          onClick={() => answerRole('lawyer_device')}
          className="w-full rounded-xl border border-slate-200/70 bg-white/5 px-4 py-3 text-right text-xs font-bold text-slate-100 hover:bg-white/10 disabled:opacity-60 dark:border-white/10"
        >
          <span className="block">جهاز محامي</span>
          <span className="mt-0.5 block text-[10px] font-normal text-slate-400">
            بيتربط بمكتب بكود ربط، وبياخد صلاحياته من المكتب.
          </span>
        </button>
        <p className="text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
          جهاز لسه ما اتجاوبش السؤال ده بيفضل على بياناته هو بس، وما بيسحبش أي بيانات من أي مكتب.
        </p>
      </div>,
      { title: 'Legal AI Pro — أول فتح', subtitle: 'التليفون ده تليفون المدير العام ولا جهاز محامي؟' }
    );
  }

  if (state.status === 'loading') {
    return card(
      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-300">
        <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
        <span>{isOfficePc ? 'بيجهّز جهاز المكتب…' : 'جارٍ التحقق من صلاحيات هذا الجهاز…'}</span>
      </div>
    );
  }

  if (state.status === 'hub_outdated') {
    return card(
      <div className="space-y-4">
        <div className="flex items-start gap-2 text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-xl p-3">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            جهاز المكتب يعمل لكن نسخته أقدم من نسخة هذه الواجهة، فلا يعرف مسارات الربط. شغّل نسخة المكتب
            الجديدة على الجهاز، ثم اضغط تحديث الصفحة.
          </span>
        </div>
        {state.detail && (
          <p className="text-[10px] text-slate-600 dark:text-slate-400" dir="ltr">
            {state.detail}
          </p>
        )}
        <button
          onClick={() => void repairAndReload()}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 text-[var(--accent-contrast)] text-xs font-bold hover:bg-amber-400"
        >
          <RotateCcw className="w-4 h-4" />
          <span>مسح الكاش وتحديث الصفحة</span>
        </button>
        <button
          onClick={() => run(session.refresh)}
          className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-slate-200/70 dark:border-white/10 text-slate-500 dark:text-slate-400 text-[11px] font-bold hover:bg-white/5"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>إعادة المحاولة</span>
        </button>
      </div>
    );
  }

  if (state.status === 'ready') {
    // App shows the workspace; this is only a safety net.
    return card(<p className="text-xs text-slate-500 dark:text-slate-300">جارٍ فتح البرنامج…</p>);
  }

  // جهاز تم إلغاء ربطه من المكتب: الرسالة الصح هي سبب الإيقاف، مش «مش قادر
  // يقرا نفسه». من غير كده المستخدم بيدوّر في المشكلة الغلط.
  if (state.status === 'revoked' || state.revoked) {
    return card(
      <div className="space-y-4">
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-[11px] text-rose-100 leading-relaxed">
          {state.error || 'تم إيقاف صلاحية هذا الجهاز من الإدارة. لا يمكنه الاتصال أو المزامنة. اطلب رمز ربط جديد من جهاز المكتب.'}
        </div>
        <button
          onClick={() => run(session.refresh)}
          disabled={busy}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 text-xs font-bold hover:from-amber-400 hover:to-amber-500 disabled:opacity-60"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
          <span>إعادة المحاولة</span>
        </button>
        <button
          onClick={copyDeviceId}
          className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-950/60 border border-slate-200/70 dark:border-white/10 text-[11px] text-slate-300 font-mono hover:border-amber-400/40"
        >
          <span className="truncate">{deviceId}</span>
          {machineName ? (
            <span className="shrink-0 text-[10px] text-slate-500 dark:text-slate-400" dir="ltr">
              {machineName}
            </span>
          ) : null}
          {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
        </button>
      </div>
    );
  }

  // Office PC: no scanning needed, the machine itself is the authority.
  //
  // قاعدة صلبة: جهاز المكتب ما يشوفش بوابة أجهزة ولا «مكتب غير متاح».
  // حالته إما «بيفتح» (مع السبب والفحص بيعيد لوحده) أو عيب حقيقي بكوده
  // المسمّى. قبل كده أي whoami بطيء أو مرفوض كان بيرسم هنا بوابة «دخول
  // الأجهزة» بخانات ربط — على السيرفر نفسه.
  if (isOfficePc) {
    const starting = state.status === 'starting';
    return card(
      <div className="space-y-4">
        <div
          className={`flex items-start gap-2 rounded-xl border p-3 text-[11px] leading-relaxed ${
            starting
              ? 'border-amber-500/30 bg-amber-500/10 text-amber-100'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-100'
          }`}
        >
          {starting ? (
            <Loader2 className="w-4 h-4 shrink-0 mt-0.5 animate-spin" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>
            {state.error || (starting
              ? 'جهاز المكتب بيفتح. البرنامج بيعيد لوحده.'
              : 'جهاز المكتب مش قادر يثبت هويته. جرّب «إعادة المحاولة»، ولو فضلت الحالة دي ابعت التقرير.')}
          </span>
        </div>
        {state.detail && (
          <p className="text-[10px] text-slate-600 dark:text-slate-400" dir="ltr">
            {state.detail}
          </p>
        )}
        {starting && <OfficeStartingNote attempts={session.officeAttempts ?? 0} />}
        <button
          onClick={() => run(session.refresh)}
          disabled={busy}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 text-xs font-bold hover:from-amber-400 hover:to-amber-500 disabled:opacity-60"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
          <span>إعادة المحاولة</span>
        </button>
        <button
          onClick={copyDeviceId}
          className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-950/60 border border-slate-200/70 dark:border-white/10 text-[11px] text-slate-300 font-mono hover:border-amber-400/40"
        >
          <span className="truncate">{deviceId}</span>
          {machineName ? (
            <span className="shrink-0 text-[10px] text-slate-500 dark:text-slate-400" dir="ltr">
              {machineName}
            </span>
          ) : null}
          {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
        </button>
        {!starting && (
          <button
            onClick={() => void repairAndReload()}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-slate-200/70 dark:border-white/10 text-slate-500 dark:text-slate-400 text-[11px] font-bold hover:bg-white/5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>مسح كاش الواجهة وإعادة التحميل</span>
          </button>
        )}
      </div>
    );
  }

  // جهاز (موبايل): طريقتين للدخول — تليفون المدير العام أو جهاز المكتب.
  // الاتنين بيفتحوا البرنامج على مخزن الجهاز، والمكتب مش شرط لدخول المحامي.
  if (isNativeShell()) {
    return card(<LawyerEntryGate onLinked={() => void run(session.refresh)} />);
  }

  // جهاز كمبيوتر مش مربوط: البوابة نفسها لازم تحمل نموذج الربط. قبل كده كان
  // النموذج موجود في الإعدادات بس، والإعدادات جوه البرنامج، والبرنامج مقفول
  // بالبوابة — حلقة مقفولة مالهاش مخرج. دلوقتي العنوان والكود والربط هنا،
  // والسبب وإعادة المحاولة معاهم. زرار الكاميرا مش هنا (ده تليفون بس).
  return card(
    <div className="space-y-4">
      {state.error && <p className="text-[11px] text-amber-200 leading-relaxed">{state.error}</p>}
      {pairStuck && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-[11px] leading-relaxed text-amber-100">
          <b>الربط تم، بس الدخول ما كملش.</b> السبب: {pairStuck}. جرّب «إعادة المحاولة»، ولو اتكرر اتأكد إن التليفون على نفس شبكة المكتب.
        </div>
      )}
      <PairingForm
        onPaired={() => {
          setPairStuck('');
          void run(session.refresh);
          window.setTimeout(() => {
            if (!document.body.innerText.includes('دخول الأجهزة')) {
              try { sessionStorage.removeItem('legalai_pair_reloaded'); } catch { /* ignore */ }
              return;
            }
            let reloaded = false;
            try { reloaded = sessionStorage.getItem('legalai_pair_reloaded') === '1'; } catch { /* ignore */ }
            if (!reloaded) {
              try { sessionStorage.setItem('legalai_pair_reloaded', '1'); } catch { /* ignore */ }
              window.location.reload();
              return;
            }
            const st = state.status;
            const reason = st === 'revoked' || state.revoked
              ? 'المكتب رفض الجهاز ده (الربط اتلغى من عنده)'
              : st === 'hub_outdated'
                ? 'نسخة المكتب أقدم من نسخة التطبيق، فمش بتعرف تتحقق من الجهاز'
                : state.error
                  ? state.error
                  : 'المكتب مش راد على التحقق بعد الربط';
            setPairStuck(reason);
          }, 2200);
        }}
      />
      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
        لو المكتب شغّال والاتصال سليم، الربط بيفتح البرنامج على طول. لو لسه مش واصل، جرّب «إعادة المحاولة» بعد ما تتأكد من العنوان.
      </p>
      <button
        onClick={() => run(session.refresh)}
        className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200/70 dark:border-white/10 text-slate-300 text-xs font-bold hover:bg-white/5"
      >
        <RefreshCw className="w-4 h-4" />
        <span>إعادة المحاولة</span>
      </button>
    </div>
  );
};
