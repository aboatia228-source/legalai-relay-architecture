import React from 'react';
import { QrCode, Loader2 } from 'lucide-react';
import { pairWithGm, type RelayLink } from '../lib/relayClient';
import { pairFromScanText } from '../lib/relayQr';
import { hasPairingCamera, scanPairingCode } from '../lib/pairingScan';

/**
 * زرار «امسح كود المدير العام»: بيفتح كاميرا التليفون، بيقرا الـQR اللي على
 * شاشة تليفون المدير العام، وبيربط على طول من المسحة الواحدة.
 *
 * لو الكاميرا مش متاحة (كمبيوتر، أو بلجن مش موجود) الزرار ما بيتعرضش خالص —
 * والكتابة بالإيد تفضل موجودة جنبه كمسار بديل. وكل فشل بيطلع برسالته:
 * مسح ملغي، كود منتهي، كود مش بتاعنا، أو رفض من الخادم — مفيش ضغطة بتضيع ساكتة.
 */
export const RelayScanButton: React.FC<{
  deviceName: string;
  onPaired: (link: RelayLink) => void;
  onError: (message: string) => void;
  disabled?: boolean;
}> = ({ deviceName, onPaired, onError, disabled = false }) => {
  const [busy, setBusy] = React.useState(false);
  const available = hasPairingCamera();

  if (!available) return null;

  const scan = async () => {
    setBusy(true);
    try {
      const scanned = await scanPairingCode();
      if (!scanned.ok) {
        onError(scanned.message);
        return;
      }
      const result = await pairFromScanText({
        text: scanned.text,
        deviceName,
        pair: (args) => pairWithGm(args),
      });
      if (result.ok === false) {
        onError(result.message);
        return;
      }
      onPaired(result.link as RelayLink);
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      data-relay-scan="1"
      disabled={disabled || busy}
      onClick={() => void scan()}
      className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/10 px-4 py-2.5 text-xs font-black text-amber-200 hover:bg-amber-500/15 disabled:opacity-60"
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <QrCode className="h-4 w-4" />}
      <span>{busy ? 'بيقرا الكود…' : 'امسح كود المدير العام'}</span>
    </button>
  );
};

export default RelayScanButton;
