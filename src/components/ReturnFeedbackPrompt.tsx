"use client";

import { FormEvent, useState } from "react";
import { Check, ThumbsDown, ThumbsUp, X } from "lucide-react";
import { useApp } from "./AppProviders";
import type { FailureReason } from "@/lib/types";

const FAILURE_REASONS: Array<{ value: FailureReason; label: string }> = [
  { value: "expired", label: "Expired" },
  { value: "min_spend", label: "Min. spend" },
  { value: "invalid", label: "Invalid" },
];

export function ReturnFeedbackPrompt() {
  const {
    lastCopied,
    showReturnPrompt,
    dismissReturnPrompt,
    submitVerification,
    recordSavings,
  } = useApp();
  const [step, setStep] = useState<"ask" | "saved_amount" | "reason" | "thanks">("ask");
  const [savedAmount, setSavedAmount] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!showReturnPrompt || !lastCopied) return null;

  const finish = () => {
    setStep("thanks");
    setTimeout(() => {
      setStep("ask");
      setSavedAmount("");
      dismissReturnPrompt();
    }, 1200);
  };

  const handleWorked = async () => {
    setSubmitting(true);
    await submitVerification(lastCopied.couponId, true);
    setSubmitting(false);
    setStep("saved_amount");
  };

  const handleLogSavings = (e: FormEvent) => {
    e.preventDefault();
    const val = Number.parseFloat(savedAmount);
    if (!Number.isNaN(val) && val > 0) {
      recordSavings(val, `${lastCopied.storeName} (${lastCopied.code})`);
    }
    finish();
  };

  const handleFailed = async (reason: FailureReason | null) => {
    setSubmitting(true);
    await submitVerification(lastCopied.couponId, false, reason);
    setSubmitting(false);
    finish();
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-3 bottom-20 z-50 mx-auto max-w-md md:bottom-6"
    >
      <div className="rounded-2xl border border-zinc-200 bg-white p-3.5 shadow-xl shadow-black/10 dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-black/40">
        {step === "thanks" ? (
          <div className="flex items-center justify-center gap-2 py-1 text-sm font-medium text-emerald-600 dark:text-emerald-400">
            <Check className="h-4 w-4" />
            Thanks! Verification updated.
          </div>
        ) : step === "saved_amount" ? (
          <form onSubmit={handleLogSavings} className="flex items-center justify-between gap-2">
            <label className="flex flex-1 items-center gap-2 text-xs font-medium text-zinc-800 dark:text-zinc-200">
              <span>Awesome! Saved $</span>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                autoFocus
                value={savedAmount}
                onChange={(e) => setSavedAmount(e.target.value)}
                placeholder="15.00"
                className="h-8 w-20 rounded-lg border border-zinc-200 bg-zinc-50 px-2 text-xs font-semibold text-zinc-950 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50"
              />
            </label>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="submit"
                className="h-8 rounded-lg bg-emerald-600 px-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Log
              </button>
              <button
                type="button"
                onClick={finish}
                className="px-2 py-1 text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:text-zinc-400"
              >
                Skip
              </button>
            </div>
          </form>
        ) : step === "ask" ? (
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                Did{" "}
                <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100">
                  {lastCopied.code}
                </span>{" "}
                work?
              </p>
              <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                {lastCopied.storeName}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                disabled={submitting}
                onClick={handleWorked}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white transition hover:bg-emerald-700 active:scale-95 disabled:opacity-50"
              >
                <ThumbsUp className="h-3.5 w-3.5" />
                Yes
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setStep("reason")}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-xs font-semibold text-zinc-800 transition hover:bg-zinc-100 active:scale-95 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
              >
                <ThumbsDown className="h-3.5 w-3.5" />
                No
              </button>
              <button
                type="button"
                aria-label="Dismiss"
                onClick={() => {
                  setStep("ask");
                  dismissReturnPrompt();
                }}
                className="inline-flex h-9 w-8 items-center justify-center rounded-xl text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Why didn&apos;t <span className="font-mono font-semibold">{lastCopied.code}</span> work? (optional)
              </p>
              <button
                type="button"
                onClick={() => handleFailed(null)}
                disabled={submitting}
                className="text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
              >
                Skip
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {FAILURE_REASONS.map((r) => (
                <button
                  key={r.value}
                  type="button"
                  disabled={submitting}
                  onClick={() => handleFailed(r.value)}
                  className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-800 transition hover:border-red-300 hover:bg-red-50 hover:text-red-700 active:scale-95 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:border-red-800 dark:hover:bg-red-950/50 dark:hover:text-red-300"
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
