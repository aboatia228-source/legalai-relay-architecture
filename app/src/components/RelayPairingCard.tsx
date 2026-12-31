import React from 'react';
import QRCode from 'qrcode';
import { Copy, Check, RefreshCw, Smartphone, Clock } from 'lucide-react';
import { relayServerState, startRelayServerForGm, type RelayServerState } from '../lib/relayServer';
import { formatPairingCode, formatRelayAddress } from '../lib/relayPairing';
import { RELAY_CODE_TTL_MS, buildRelayQrPayload, relayCodeExpiry } from '../lib/relayQr';

/**
 * كارت «ربط المحامين» على تليفون المدير العام.
 *
 * بيعرض حاجتين بس المحامي محتاجهم: عنوان التليفون، وكود الربط. والكود بيتولد
 * على الجهاز وبيتغير بعد كل ربط، فمش رقم ثابت يتناقل بين الناس.
 */
export const RelayPairingCard: React.FC = () => {
  const [state, setState] = React.useState<RelayServerState | null>(null);
  const [copied, setCopied] = React.useState(false);
  const [qr, setQr] = React.useState('');
  const [qrError, setQrError] = React.useState('');

  React.useEffect(() => {
    let cancelled = false;
    const load = async () => {
      // الخادم ممكن يكون لسه ما اشتغلش: بنحاول نشغّله قبل ما نقرا الحالة.
      await startRelayServerForGm();
      const next = await relayServerState();
      if (!cancelled) setState(next);
    };
    void load();
    const timer = window.setInterval(load, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  const address = formatRelayAddress(state?.address);
  const code = formatPairingCode(state?.pairingCode);
  const devices = state?.devices || [];

  /**
   * وقت انتهاء الكود اللي في الـQR = نفس مدة الكود المكتوب (عشر دقايق من
   * إصداره). الـQR ما بيعيشش أطول من الكود، وما بيحملش أي توكن.
   */
  const expiresAt = relayCodeExpiry(state?.codeIssuedAt);
  const expiresAtMs = Date.parse(expiresAt) || 0;

  React.useEffect(() => {
    let cancelled = false;
    if (!address || !code) {
      setQr('');
      setQrError('');
      return;
    }
    if (!expiresAt) {
      // الكود موجود بس وقت إصداره مش واصل: ما بنخترعش مدة من عندنا، بنقولها.
      setQr('');
      setQrError('الخادم ما بعتش وقت إصدار الكود — اكتب العنوان والكود بالإيد.');
      return;
    }
    try {
      const payload = buildRelayQrPayload({ address, code, expiresAt });
      QRCode.toDataURL(payload, { margin: 1, width: 320, errorCorrectionLevel: 'M' })
        .then((url) => {
          if (cancelled) return;
          setQr(url);
          setQrError('');
        })
        .catch((error: unknown) => {
          if (cancelled) return;
          setQr('');
          setQrError(String((error as Error)?.message || error));
        });
    } catch (error) {
      setQr('');
      setQrError(String((error as Error)?.message || error));
    }
    return () => {
      cancelled = true;
    };
  }, [address, code, expiresAt]);

  const remainingMinutes = expiresAtMs ? Math.max(0, Math.round((expiresAtMs - Date.now()) / 60000)) : 0;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${address} · ${code}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* النسخ اختياري */
    }
  };

  return (
    <div
      data-relay-pairing="1"
      dir="rtl"
      className="rounded-2xl border border-slate-200/70 bg-slate-900/95 p-4 shadow-lg dark:border-white/10"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-100">
          <Smartphone className="h-4 w-4 text-amber-400" />
          ربط المحامين بتليفون المدير العام
        </h3>
        <button
          type="button"
          onClick={() => void copy()}
          disabled={!address || !code}
          className="flex items-center gap-1 rounded-lg border border-slate-200/70 px-2 py-1 text-[10px] font-bold text-slate-300 hover:bg-white/5 disabled:opacity-50 dark:border-white/10"
        >
          {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
          <span>نسخ</span>
        </button>
      </div>

      {state && !state.running && (
        <p className="mt-2 flex items-center gap-1 text-[11px] font-semibold text-amber-300">
          <RefreshCw className="h-3 w-3 animate-spin" />
          الخادم مش شغال{state.error ? `: ${state.error}` : ' — بيحاول تاني'}
        </p>
      )}

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200/70 bg-slate-950 p-3 dark:border-white/10">
          <p className="text-[10px] font-bold text-slate-400">عنوان التليفون</p>
          <p className="mt-1 font-mono text-sm text-slate-100" dir="ltr">
            {address || 'بيتحدد لما الشبكة توصل'}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200/70 bg-slate-950 p-3 dark:border-white/10">
          <p className="text-[10px] font-bold text-slate-400">كود الربط</p>
          <p className="mt-1 font-mono text-lg font-black tracking-widest text-amber-300" dir="ltr">
            {code || '—'}
          </p>
          <p className="mt-1 block text-[10px] leading-5 text-slate-400">بيتغير بعد كل ربط وبعد 10 دقايق.</p>
        </div>
      </div>

      {/* المسحة: المحامي بيفتح الكاميرا على الشاشة دي مرة واحدة ويربط. الكود
          المكتوب فضل فوق زي ما هو، عشان لو الكاميرا مش متاحة يكتبه بالإيد. */}
      <div className="mt-3 rounded-xl border border-slate-200/70 bg-slate-950 p-3 dark:border-white/10">
        <p className="text-[10px] font-bold text-slate-400">امسح الكود من تليفون المحامي</p>
        {qr ? (
          <div className="mt-2 flex flex-col items-center gap-2">
            <img
              data-relay-qr="1"
              src={qr}
              alt="كود ربط تليفون المدير العام"
              className="h-44 w-44 rounded-lg bg-white p-1.5"
            />
            <p className="flex items-center gap-1 text-[10px] font-bold text-slate-400">
              <Clock className="h-3 w-3" />
              {remainingMinutes > 0 ? `صالح ${remainingMinutes} دقيقة كمان` : 'بيتجدّد دلوقتي'}
              <span className="text-slate-600">·</span>
              <span>نفس مدة الكود المكتوب</span>
            </p>
          </div>
        ) : (
          <p className="mt-1 block text-[11px] leading-6 text-slate-400">
            {qrError || 'الكود لسه بيتجهّز — اكتب العنوان والكود بالإيد لحد ما يظهر.'}
          </p>
        )}
      </div>

      <p className="mt-3 block text-[11px] leading-6 text-slate-200">
        الأجهزة المربوطة: <span className="font-bold">{devices.length}</span>
        {devices.length > 0 && (
          <span className="text-slate-400">
            {' '}· {devices.map((device) => device.name).slice(0, 3).join('، ')}
          </span>
        )}
      </p>
      <p className="mt-2 block text-[10px] leading-5 text-slate-400">
        المحامي بيكتب العنوان والكود على تليفونه. كل شغله بيوصل هنا الأول، والمكتب ما بيتكلمش مع المحامي مباشرة.
      </p>

      {/* المستندات المستلمة على التليفون وحالتها. «مستلم» معناها وصل هنا ولسه
          ما راحش للمكتب — الشغل واقف على تليفون المدير العام مش على المحامي. */}
      <div className="mt-3 rounded-xl border border-slate-200/70 bg-slate-950 p-3 dark:border-white/10">
        <p className="text-[10px] font-bold text-slate-400">مستندات مستلمة على التليفون</p>
        {(state?.uploads || []).length === 0 ? (
          <p className="mt-1 block text-[11px] leading-6 text-slate-400">مفيش مستندات وصلت لسه.</p>
        ) : (
          <ul className="mt-1 space-y-1">
            {(state?.uploads || []).slice(-5).reverse().map((upload) => (
              <li key={upload.id} className="flex items-center justify-between gap-2 text-[11px] text-slate-200">
                {/* اسم الملف بيخلط عربي ولاتيني وتاريخ بأرقام. مع اتجاه تلقائي
                    (dir=auto) الفقرة بتبقى RTL فالأرقام بتتقلب ترتيبها، والاسم
                    بيتقري «pdf.31-12-2026». الاتجاه هنا LTR مع عزل ثنائي الاتجاه:
                    الاسم بيتقري بترتيبه زي ما اتخزن بالظبط، والقيمة نفسها ما
                    اتلمستش. */}
                <span
                  className="truncate"
                  dir="ltr"
                  style={{ unicodeBidi: 'isolate' }}
                  title={upload.fileName}
                >
                  {upload.fileName}
                </span>
                <span className="shrink-0 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                  {upload.state === 'received' ? 'مستلم' : upload.state}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default RelayPairingCard;
