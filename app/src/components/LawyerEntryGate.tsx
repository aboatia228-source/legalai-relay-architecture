import React from 'react';
import { Link2, Building2, Loader2, AlertTriangle, ArrowRight } from 'lucide-react';
import { pairWithGm } from '../lib/relayClient';
import { formatPairingCode, isPairingCodeShape, normalizePairingCode } from '../lib/relayPairing';
import { DevicePairingScreen } from './DevicePairingScreen';
import { RelayScanButton } from './RelayScanButton';

/**
 * بوابة جهاز المحامي: طريقتين للدخول، وكل واحدة مستقلة عن التانية.
 *
 * - «اربط بتليفون المدير العام»: العنوان + الكود. ده المسار الطبيعي في
 *   المعمار الجديد — المحامي بيكلّم تليفون المدير العام، والمكتب اختياري.
 * - «اربط بجهاز المكتب»: زي ما كان بالظبط، ما اتغيّرش وما اتشالش.
 *
 * الجهاز اللي ما اتربطش بأي طريقة بيفضل على مخزنه الفاضي وما بيسحبش حاجة.
 */
export const LawyerEntryGate: React.FC<{ onLinked: () => void }> = ({ onLinked }) => {
  const [path, setPath] = React.useState<'relay' | 'office'>('relay');
  const [address, setAddress] = React.useState('');
  const [code, setCode] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const pair = async () => {
    setError(null);
    setBusy(true);
    const result = await pairWithGm({ address, code, deviceName: 'جهاز محامي' });
    setBusy(false);
    if (result.ok && result.link) {
      onLinked();
      return;
    }
    setError(result.error || 'الربط ما كملش.');
  };

  if (path === 'office') {
    return (
      <div className="space-y-3">
        <button
          type="button"
          data-gate-back="relay"
          onClick={() => setPath('relay')}
          className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400 hover:text-slate-200"
        >
          <ArrowRight className="w-3.5 h-3.5" />
          <span>رجوع لخيار تليفون المدير العام</span>
        </button>
        <DevicePairingScreen onLinked={onLinked} />
      </div>
    );
  }

  const codeReady = isPairingCodeShape(normalizePairingCode(code));

  return (
    <div className="space-y-4" data-gate="lawyer-two-paths">
      <div className="space-y-3" data-gate-path="relay">
        <div className="flex items-center gap-2">
          <Link2 className="w-4 h-4 text-amber-400" />
          <h2 className="text-xs font-black text-slate-100">اربط بتليفون المدير العام</h2>
        </div>
        <p className="text-[11px] leading-relaxed text-slate-400">
          على تليفون المدير العام افتح «المستخدمون والمزامنة» واضغط «امسح كود المدير العام» — مسحة واحدة بتربطك.
          ولو الكاميرا مش متاحة، العنوان والكود اللي على شاشته بيتكتبوا هنا.
        </p>

        {/* المسحة هي الطريق الأول. الكتابة بالإيد تحتها كمسار بديل، مش بدل. */}
        <RelayScanButton
          deviceName="جهاز محامي"
          disabled={busy}
          onPaired={() => onLinked()}
          onError={(message) => setError(message)}
        />

        <div className="flex items-center gap-2 text-[10px] text-slate-600 dark:text-slate-500">
          <span className="h-px flex-1 bg-slate-200/60 dark:bg-white/10" />
          <span>أو اكتب العنوان والكود بإيدك</span>
          <span className="h-px flex-1 bg-slate-200/60 dark:bg-white/10" />
        </div>
        <label className="block space-y-1">
          <span className="text-[10px] font-bold text-slate-400">عنوان جهاز المكتب (تليفون المدير العام)</span>
          <input
            data-gate-field="relay-address"
            dir="ltr"
            inputMode="url"
            autoCapitalize="off"
            autoCorrect="off"
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            placeholder="192.168.1.20:8099"
            className="w-full rounded-xl border border-slate-200/70 bg-slate-950/60 px-3 py-2.5 text-left text-xs text-slate-100 placeholder:text-slate-600 focus:border-amber-400/60 focus:outline-none dark:border-white/10"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-[10px] font-bold text-slate-400">كود الربط</span>
          <input
            data-gate-field="relay-code"
            dir="ltr"
            inputMode="text"
            autoCapitalize="characters"
            autoCorrect="off"
            value={code}
            onChange={(event) => setCode(formatPairingCode(event.target.value))}
            placeholder="ABC-123"
            className="w-full rounded-xl border border-slate-200/70 bg-slate-950/60 px-3 py-2.5 text-center text-base font-black tracking-[0.25em] text-slate-100 placeholder:text-slate-600 focus:border-amber-400/60 focus:outline-none dark:border-white/10"
          />
        </label>
        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-2.5 text-[11px] leading-relaxed text-rose-100">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        <button
          type="button"
          data-gate-action="pair-relay"
          disabled={busy || !address.trim() || !codeReady}
          onClick={() => void pair()}
          className="w-full rounded-xl bg-amber-500 px-4 py-3 text-xs font-black text-slate-950 shadow-lg shadow-amber-500/20 hover:bg-amber-400 disabled:opacity-50"
        >
          {busy ? 'بيربط…' : 'اربط الجهاز بالمكتب'}
        </button>
      </div>

      <div className="flex items-center gap-2 text-[10px] text-slate-600 dark:text-slate-500">
        <span className="h-px flex-1 bg-slate-200/60 dark:bg-white/10" />
        <span>أو</span>
        <span className="h-px flex-1 bg-slate-200/60 dark:bg-white/10" />
      </div>

      <button
        type="button"
        data-gate-path="office"
        onClick={() => setPath('office')}
        className="flex w-full items-center gap-3 rounded-xl border border-slate-200/70 bg-white/5 px-4 py-3 text-right hover:bg-white/10 dark:border-white/10"
      >
        <Building2 className="w-4 h-4 shrink-0 text-slate-300" />
        <span className="flex-1">
          <span className="block text-xs font-bold text-slate-100">اربط بجهاز المكتب</span>
          <span className="mt-0.5 block text-[10px] font-normal text-slate-400">
            نفس الطريقة القديمة بكود ربط من جهاز المكتب.
          </span>
        </span>
      </button>

      <p className="text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
        الجهاز اللي ما اتربطش بأي طريقة بيفضل على بياناته هو، وما بيسحبش أي حاجة من أي مكتب. وتقدر تضيف الربط التاني بعدين من شاشة «المستخدمون والمزامنة».
      </p>
    </div>
  );
};
