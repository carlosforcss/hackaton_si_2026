import QRCode from "qrcode";
import { useEffect, useState } from "react";

type Props = { value: string; size?: number; label: string };

/** QR as inline SVG (modules are dark on a light quiet zone in both themes so phones can scan it). */
export function QrCode({ value, size = 96, label }: Props) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    let current = true;
    QRCode.toString(value, { type: "svg", margin: 1, errorCorrectionLevel: "M" })
      .then((markup) => current && setSvg(markup))
      .catch(() => current && setSvg(""));
    return () => {
      current = false;
    };
  }, [value]);
  return (
    <div
      className="qr"
      role="img"
      aria-label={label}
      style={{ width: size, height: size }}
      // The markup comes from the qrcode library for our own URL; nothing user-authored is interpolated.
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
