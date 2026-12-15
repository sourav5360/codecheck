"use client";

import { useMemo, useState } from "react";
import { Scale, X } from "lucide-react";
import { cn } from "@/lib/utils";

type MetricUnit = "g" | "kg" | "mL" | "L" | "units";

interface UnitOption {
  price: string;
  qty: string;
  unit: MetricUnit;
}

function getFamily(u: MetricUnit): "mass" | "volume" | "count" {
  if (u === "g" || u === "kg") return "mass";
  if (u === "mL" || u === "L") return "volume";
  return "count";
}

function computeNormalizedUnitPrice(opt: UnitOption): {
  perBase: number;
  unitLabel: string;
} | null {
  const price = Number.parseFloat(opt.price);
  const qty = Number.parseFloat(opt.qty);
  if (Number.isNaN(price) || Number.isNaN(qty) || price <= 0 || qty <= 0) {
    return null;
  }

  switch (opt.unit) {
    case "g":
      return { perBase: (price / qty) * 100, unitLabel: "/ 100 g" };
    case "kg":
      return { perBase: (price / (qty * 1000)) * 100, unitLabel: "/ 100 g" };
    case "mL":
      return { perBase: (price / qty) * 1000, unitLabel: "/ L" };
    case "L":
      return { perBase: price / qty, unitLabel: "/ L" };
    case "units":
    default:
      return { perBase: price / qty, unitLabel: "/ unit" };
  }
}

interface UnitPriceModalProps {
  open: boolean;
  onClose: () => void;
}

export function UnitPriceModal({ open, onClose }: UnitPriceModalProps) {
  const [optA, setOptA] = useState<UnitOption>({ price: "", qty: "", unit: "g" });
  const [optB, setOptB] = useState<UnitOption>({ price: "", qty: "", unit: "g" });

  const comparison = useMemo(() => {
    const a = computeNormalizedUnitPrice(optA);
    const b = computeNormalizedUnitPrice(optB);
    const sameFamily = getFamily(optA.unit) === getFamily(optB.unit);

    if (!a || !b || !sameFamily) {
      return { a, b, sameFamily, winner: null as "A" | "B" | "tie" | null, pctSaved: 0 };
    }

    if (Math.abs(a.perBase - b.perBase) < 0.0001) {
      return { a, b, sameFamily, winner: "tie" as const, pctSaved: 0 };
    }

    if (a.perBase < b.perBase) {
      return {
        a,
        b,
        sameFamily,
        winner: "A" as const,
        pctSaved: Math.round(((b.perBase - a.perBase) / b.perBase) * 100),
      };
    }

    return {
      a,
      b,
      sameFamily,
      winner: "B" as const,
      pctSaved: Math.round(((a.perBase - b.perBase) / a.perBase) * 100),
    };
  }, [optA, optB]);

  if (!open) return null;

  const renderRow = (
    label: "Option A" | "Option B",
    opt: UnitOption,
    setOpt: (next: UnitOption) => void,
    result: { perBase: number; unitLabel: string } | null,
    isWinner: boolean
  ) => (
    <div
      className={cn(
        "rounded-2xl border p-3 transition",
        isWinner
          ? "border-emerald-500 bg-emerald-50/60 dark:border-emerald-500/70 dark:bg-emerald-950/30"
          : "border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950"
      )}
    >
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
          {label}
        </span>
        {result && (
          <span
            className={cn(
              "text-xs font-extrabold",
              isWinner
                ? "text-emerald-700 dark:text-emerald-400"
                : "text-zinc-600 dark:text-zinc-400"
            )}
          >
            ${result.perBase.toFixed(2)} {result.unitLabel}
          </span>
        )}
      </div>
      <div className="grid grid-cols-3 gap-2">
        <input
          type="number"
          inputMode="decimal"
          min="0"
          step="any"
          value={opt.price}
          onChange={(e) => setOpt({ ...opt, price: e.target.value })}
          placeholder="Price ($)"
          className="h-9 rounded-xl border border-zinc-200 bg-white px-2.5 text-xs text-zinc-950 focus:border-emerald-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
        />
        <input
          type="number"
          inputMode="decimal"
          min="0"
          step="any"
          value={opt.qty}
          onChange={(e) => setOpt({ ...opt, qty: e.target.value })}
          placeholder="Qty"
          className="h-9 rounded-xl border border-zinc-200 bg-white px-2.5 text-xs text-zinc-950 focus:border-emerald-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
        />
        <select
          value={opt.unit}
          onChange={(e) => setOpt({ ...opt, unit: e.target.value as MetricUnit })}
          className="h-9 rounded-xl border border-zinc-200 bg-white px-2 text-xs font-medium text-zinc-950 focus:border-emerald-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
        >
          <option value="g">g</option>
          <option value="kg">kg</option>
          <option value="mL">mL</option>
          <option value="L">L</option>
          <option value="units">units</option>
        </select>
      </div>
    </div>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Unit price calculator"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-3xl border border-zinc-200 bg-white p-4 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-zinc-950 dark:text-zinc-50">
            <Scale className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            Unit-Price Calculator
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close calculator"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 space-y-2.5">
          {renderRow("Option A", optA, setOptA, comparison.a, comparison.winner === "A")}
          {renderRow("Option B", optB, setOptB, comparison.b, comparison.winner === "B")}
        </div>

        <div className="mt-3 rounded-xl bg-zinc-100 px-3 py-2.5 text-center text-xs font-semibold text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
          {!comparison.sameFamily ? (
            <span className="text-amber-700 dark:text-amber-300">
              Select matching unit types (mass, volume, or units) to compare.
            </span>
          ) : comparison.winner === "A" ? (
            <span className="text-emerald-700 dark:text-emerald-400">
              Option A is {comparison.pctSaved}% cheaper!
            </span>
          ) : comparison.winner === "B" ? (
            <span className="text-emerald-700 dark:text-emerald-400">
              Option B is {comparison.pctSaved}% cheaper!
            </span>
          ) : comparison.winner === "tie" ? (
            <span>Both options cost the exact same per unit.</span>
          ) : (
            <span className="font-normal text-zinc-500 dark:text-zinc-400">
              Enter price &amp; quantity for both options to compare.
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
