"use client";

import { useEffect, useRef, useState } from "react";
import JsBarcode from "jsbarcode";
import QRCode from "qrcode";
import { X } from "lucide-react";

interface BarcodeModalProps {
  open: boolean;
  code: string;
  storeName: string;
  title: string;
  onClose: () => void;
}

export function BarcodeModal({
  open,
  code,
  storeName,
  title,
  onClose,
}: BarcodeModalProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !code) return;

    if (svgRef.current) {
      try {
        JsBarcode(svgRef.current, code, {
          format: "CODE128",
          lineColor: "#000000",
          background: "#ffffff",
          width: 2,
          height: 68,
          displayValue: false,
          margin: 8,
        });
      } catch {
        // Fallback if code contains unsupported characters
      }
    }

    QRCode.toDataURL(code, {
      width: 168,
      margin: 1,
      color: { dark: "#000000", light: "#ffffff" },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(null));
  }, [open, code]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`In-store barcode for ${code}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      {/* Always high-contrast pure white card for reliable optical scanning */}
      <div
        className="w-full max-w-sm rounded-3xl bg-white p-5 text-zinc-950 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
              {storeName} · In-Store Pass
            </p>
            <p className="mt-0.5 truncate text-sm font-medium text-zinc-700">
              {title}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close barcode modal"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-zinc-600 hover:bg-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Code 128 Barcode */}
        <div className="mt-4 flex flex-col items-center rounded-2xl border border-zinc-200 bg-white p-3">
          <svg ref={svgRef} className="max-w-full" />
          <p className="mt-1 font-mono text-xl font-extrabold tracking-[0.18em] text-black">
            {code}
          </p>
        </div>

        {/* QR Code */}
        {qrDataUrl && (
          <div className="mt-3 flex flex-col items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrDataUrl}
              alt={`QR code for ${code}`}
              className="h-36 w-36 rounded-xl border border-zinc-200 bg-white p-1"
            />
            <p className="mt-2 text-[11px] text-zinc-500">
              Show this screen to the cashier · Works offline
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
