"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import JsBarcode from "jsbarcode";
import QRCode from "qrcode";
import { X } from "lucide-react";
import type { LoyaltyBarcodeFormat } from "@/lib/types";

interface BarcodeModalProps {
  open: boolean;
  code: string;
  storeName: string;
  title: string;
  barcodeFormat?: LoyaltyBarcodeFormat | "BOTH";
  onClose: () => void;
}

export function BarcodeModal({
  open,
  code,
  storeName,
  title,
  barcodeFormat = "BOTH",
  onClose,
}: BarcodeModalProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  const showLinear = barcodeFormat !== "QR";
  const showQr = barcodeFormat === "QR" || barcodeFormat === "BOTH";

  useEffect(() => {
    if (!open || !code) return;

    if (showLinear && svgRef.current) {
      const fmt =
        barcodeFormat === "EAN13" && /^\d{12,13}$/.test(code)
          ? "EAN13"
          : "CODE128";
      try {
        JsBarcode(svgRef.current, code, {
          format: fmt,
          lineColor: "#000000",
          background: "#ffffff",
          width: 2,
          height: 76,
          displayValue: false,
          margin: 8,
        });
      } catch {
        try {
          JsBarcode(svgRef.current, code, {
            format: "CODE128",
            lineColor: "#000000",
            background: "#ffffff",
            width: 2,
            height: 76,
            displayValue: false,
            margin: 8,
          });
        } catch {
          // ignore
        }
      }
    }

    if (showQr) {
      QRCode.toDataURL(code, {
        width: barcodeFormat === "QR" ? 220 : 168,
        margin: 1,
        color: { dark: "#000000", light: "#ffffff" },
      })
        .then((url) => setQrDataUrl(url))
        .catch(() => setQrDataUrl(null));
    } else {
      setQrDataUrl(null);
    }
  }, [open, code, barcodeFormat, showLinear, showQr]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`In-store barcode for ${code}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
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

        {/* Linear Barcode (Code 128 / EAN-13) */}
        {showLinear && (
          <div className="mt-4 flex flex-col items-center rounded-2xl border border-zinc-200 bg-white p-3">
            <svg ref={svgRef} className="max-w-full" />
            <p className="mt-1 font-mono text-xl font-extrabold tracking-[0.16em] text-black">
              {code}
            </p>
          </div>
        )}

        {/* QR Code */}
        {showQr && qrDataUrl && (
          <div className="mt-3 flex flex-col items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrDataUrl}
              alt={`QR code for ${code}`}
              className={
                barcodeFormat === "QR"
                  ? "h-52 w-52 rounded-xl border border-zinc-200 bg-white p-2"
                  : "h-36 w-36 rounded-xl border border-zinc-200 bg-white p-1"
              }
            />
            {barcodeFormat === "QR" && (
              <p className="mt-2 font-mono text-lg font-extrabold tracking-[0.14em] text-black">
                {code}
              </p>
            )}
          </div>
        )}

        <p className="mt-3 text-center text-[11px] text-zinc-500">
          Show this screen to the cashier · Works offline
        </p>
      </div>
    </div>,
    document.body
  );
}
