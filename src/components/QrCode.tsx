import { useEffect, useState } from "react";
import QRCode from "qrcode";

/** Renders `value` as a QR code in the browser (qrcode library). `value` is a server-built payment URI. */
export default function QrCode({ value, label }: { value: string; label: string }) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(value, { width: 480, margin: 0, errorCorrectionLevel: "M" })
      .then((url) => !cancelled && setSrc(url))
      .catch(() => !cancelled && setSrc(null));
    return () => { cancelled = true; };
  }, [value]);

  return src ? <img className="qr" src={src} alt={label} /> : <div className="qr qr-empty" />;
}
