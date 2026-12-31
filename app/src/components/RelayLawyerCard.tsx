import React from 'react';
import { Link2, Upload, Check, AlertTriangle } from 'lucide-react';
import {
  pairWithGm,
  readRelayLink,
  uploadToGm,
  writeRelayLink,
  type RelayLink,
} from '../lib/relayClient';
import { buildRelayFileName, formatPairingCode, isPairingCodeShape } from '../lib/relayPairing';
import { RelayScanButton } from './RelayScanButton';

/**
 * كارت المحامي: بيربط على تليفون المدير العام ويرفع عليه مستنداته.
 *
 * ما فيهوش أي مسار للمكتب. العنوان اللي بيكتبه هو تليفون المدير العام، ولو
 * التليفون مقفول الرفع بيقول السبب وما بيروحش لمكان تاني.
 */
export const RelayLawyerCard: React.FC<{ deviceName?: string }> = ({ deviceName = 'جهاز محامي' }) => {
  const [link, setLink] = React.useState<RelayLink | null>(() => readRelayLink());
  const [address, setAddress] = React.useState('');
  const [code, setCode] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState<{ ok: boolean; text: string } | null>(null);
  const [docType, setDocType] = React.useState('مستند');
  const fileRef = React.useRef<HTMLInputElement | null>(null);

  const pair = async () => {
    setBusy(true);
    setMessage(null);
    const result = await pairWithGm({ address, code, deviceName });
    setBusy(false);
    if (result.ok && result.link) {
      setLink(result.link);
      setCode('');
      setMessage({ ok: true, text: 'اتربطت بتليفون المدير العام.' });
    } else {
      setMessage({ ok: false, text: result.error || 'الربط ما كملش.' });
    }
  };

  const unlink = () => {
    writeRelayLink(null);
    setLink(null);
    setMessage({ ok: true, text: 'اتشال الربط من الجهاز.' });
  };

  const upload = async () => {
    const file = fileRef.current?.files?.[0];
    if (!link) {
      setMessage({ ok: false, text: 'اربط بتليفون المدير العام الأول.' });
      return;
    }
    if (!file) {
      setMessage({ ok: false, text: 'اختار المستند اللي عايز ترفعه.' });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const dataBase64 = await readFileAsBase64(file);
      const fileName = buildRelayFileName({
        docType,
        date: new Date().toISOString().slice(0, 10),
        extension: file.name.toLowerCase().endsWith('.pdf') ? 'pdf' : 'bin',
      });
      const result = await uploadToGm({
        link,
        fileName,
        docType,
        mimeType: file.type || 'application/pdf',
        dataBase64,
      });
      setBusy(false);
      if (result.ok) {
        if (fileRef.current) fileRef.current.value = '';
        setMessage({ ok: true, text: `المستند وصل تليفون المدير العام: ${fileName}` });
      } else {
        setMessage({ ok: false, text: result.error || 'الرفع ما كملش.' });
      }
    } catch {
      setBusy(false);
      setMessage({ ok: false, text: 'مش قادر أقرا الملف.' });
    }
  };

  return (
    <div data-relay-lawyer="1" dir="rtl" className="rounded-2xl border border-slate-200/70 bg-white/5 p-4 dark:border-white/10">
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-100">
        <Link2 className="h-4 w-4 text-amber-400" />
        الربط بتليفون المدير العام
      </h3>

      {link ? (
        <div className="mt-3 space-y-2">
          <p className="flex items-center gap-1 text-[11px] font-bold text-emerald-300">
            <Check className="h-3 w-3" /> مربوط على <span dir="ltr" className="font-mono">{link.address}</span>
          </p>
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-[10px] font-bold text-slate-400">
              نوع المستند
              <input
                value={docType}
                onChange={(event) => setDocType(event.target.value)}
                className="mt-1 block w-40 rounded-lg border border-slate-200/70 bg-slate-950/40 px-2 py-1.5 text-xs text-slate-100 dark:border-white/10"
              />
            </label>
            <input
              ref={fileRef}
              type="file"
              accept="application/pdf"
              className="text-[11px] text-slate-300"
              data-relay-file="1"
            />
            <button
              type="button"
              onClick={() => void upload()}
              disabled={busy}
              className="flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
            >
              <Upload className="h-3.5 w-3.5" /> رفع المستند
            </button>
            <button
              type="button"
              onClick={unlink}
              className="rounded-lg border border-slate-200/70 px-2 py-1.5 text-[10px] text-slate-300 hover:bg-white/5 dark:border-white/10"
            >
              إلغاء الربط
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          {/* نفس مسار البوابة: مسحة واحدة، والكتابة بالإيد تحتها لو الكاميرا مش متاحة. */}
          <RelayScanButton
            deviceName={deviceName}
            disabled={busy}
            onPaired={(paired) => {
              setLink(paired);
              setCode('');
              setMessage({ ok: true, text: 'اتربطت بتليفون المدير العام.' });
            }}
            onError={(message) => setMessage({ ok: false, text: message })}
          />
          <label className="block text-[10px] font-bold text-slate-400">
            عنوان تليفون المدير العام
            <input
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              placeholder="192.168.1.7:8099"
              dir="ltr"
              className="mt-1 block w-full rounded-lg border border-slate-200/70 bg-slate-950/40 px-2 py-1.5 font-mono text-xs text-slate-100 dark:border-white/10"
            />
          </label>
          <label className="block text-[10px] font-bold text-slate-400">
            كود الربط
            <input
              value={code}
              onChange={(event) => setCode(event.target.value)}
              onBlur={() => setCode(formatPairingCode(code))}
              placeholder="ABC-234"
              dir="ltr"
              className="mt-1 block w-40 rounded-lg border border-slate-200/70 bg-slate-950/40 px-2 py-1.5 font-mono text-xs tracking-widest text-slate-100 dark:border-white/10"
            />
          </label>
          <button
            type="button"
            onClick={() => void pair()}
            disabled={busy || !address.trim() || !isPairingCodeShape(code)}
            className="rounded-lg bg-amber-500 px-3 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
          >
            ربط
          </button>
        </div>
      )}

      {message && (
        <p
          className={`mt-2 flex items-center gap-1 text-[11px] font-semibold ${message.ok ? 'text-emerald-300' : 'text-rose-300'}`}
        >
          {!message.ok && <AlertTriangle className="h-3 w-3" />}
          {message.text}
        </p>
      )}

      <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
        مستنداتك بتوصل تليفون المدير العام، وهو اللي يوصّلها للمكتب. إنت ما بتكلّمش المكتب مباشرة.
      </p>
    </div>
  );
};

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export default RelayLawyerCard;
