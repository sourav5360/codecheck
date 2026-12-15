"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { Camera, Search, X } from "lucide-react";

interface BarcodeScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDetected: (value: string) => void;
}

interface DetectedBarcode {
  rawValue?: string;
}

interface BrowserBarcodeDetector {
  detect(source: HTMLVideoElement): Promise<DetectedBarcode[]>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (options?: {
      formats?: string[];
    }) => BrowserBarcodeDetector;
  }
}

export function BarcodeScannerModal({
  open,
  onClose,
  onDetected,
}: BarcodeScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [status, setStatus] = useState<string>("Starting camera…");
  const [supported, setSupported] = useState<boolean>(true);
  const [manualUpc, setManualUpc] = useState("");

  useEffect(() => {
    if (!open) return;

    let stopped = false;
    let stream: MediaStream | null = null;
    let rafId = 0;

    async function start() {
      if (
        typeof window === "undefined" ||
        !navigator.mediaDevices?.getUserMedia ||
        !window.BarcodeDetector
      ) {
        setSupported(false);
        setStatus(
          "Live camera barcode scanning requires Chrome or Opera on Android over HTTPS. You can type a UPC/EAN below:"
        );
        return;
      }

      try {
        setSupported(true);
        setStatus("Point your camera at a product barcode (UPC / EAN)…");
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });

        if (stopped) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        const detector = new window.BarcodeDetector({
          formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "qr_code"],
        });

        const scanLoop = async () => {
          if (stopped) return;
          if (videoRef.current && videoRef.current.readyState >= 2) {
            try {
              const results = await detector.detect(videoRef.current);
              const val = results[0]?.rawValue?.trim();
              if (val) {
                onDetected(val);
                onClose();
                return;
              }
            } catch {
              // ignore individual frame errors
            }
          }
          rafId = requestAnimationFrame(scanLoop);
        };

        rafId = requestAnimationFrame(scanLoop);
      } catch {
        setSupported(false);
        setStatus("Camera permission denied or unavailable. Enter a barcode manually:");
      }
    }

    start();

    return () => {
      stopped = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, [open, onClose, onDetected]);

  if (!open) return null;

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!manualUpc.trim()) return;
    onDetected(manualUpc.trim());
    setManualUpc("");
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Scan product barcode"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-3xl border border-zinc-200 bg-white p-4 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-zinc-950 dark:text-zinc-50">
            <Camera className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            Scan Barcode
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close scanner"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {supported && (
          <div className="relative mt-3 overflow-hidden rounded-2xl bg-black aspect-[4/3]">
            <video
              ref={videoRef}
              playsInline
              muted
              className="h-full w-full object-cover"
            />
            <div className="pointer-events-none absolute inset-x-8 top-1/2 h-0.5 -translate-y-1/2 bg-emerald-400/90 shadow-[0_0_8px_#10b981]" />
          </div>
        )}

        <p className="mt-3 text-xs text-zinc-600 dark:text-zinc-400">{status}</p>

        <form onSubmit={handleManualSubmit} className="mt-3 flex gap-2">
          <input
            type="text"
            value={manualUpc}
            onChange={(e) => setManualUpc(e.target.value)}
            placeholder="Or type UPC / EAN / keyword..."
            className="h-10 flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-xs text-zinc-950 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50"
          />
          <button
            type="submit"
            className="inline-flex h-10 items-center gap-1 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <Search className="h-3.5 w-3.5" />
            Find
          </button>
        </form>
      </div>
    </div>
  );
}
