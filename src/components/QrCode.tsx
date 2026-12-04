import { useEffect, useState } from "react";
import QRCode from "qrcode";

/** Renders `value` as a QR code in the browser (qrcode library). `value` is a server-built payment URI. */
export default function QrCode({ value, label }: { value: string; label: string }) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(value, { width: 280, margin: 2, errorCorrectionLevel: "M" })
      .then((url) => !cancelled && setSrc(url))
      .catch(() => !cancelled && setSrc(null));
    return () => {
      cancelled = true;
    };
  }, [value]);

  return src ? <img className="qr" src={src} width={280} height={280} alt={label} /> : <div className="qr qr-empty" />;
}
