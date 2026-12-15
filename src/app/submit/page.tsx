"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, ChevronDown, ChevronUp, Send, Sparkles } from "lucide-react";
import {
  CATEGORIES_LIST,
  type DiscountType,
  type Region,
} from "@/lib/types";
import { TopBar } from "@/components/TopBar";

export default function SubmitPage() {
  const [storeName, setStoreName] = useState("");
  const [storeUrl, setStoreUrl] = useState("");
  const [categorySlug, setCategorySlug] = useState("electronics");
  const [region, setRegion] = useState<Region>("CA");
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [discountType, setDiscountType] = useState<DiscountType>("percent");
  const [discountValue, setDiscountValue] = useState("");
  const [maxDiscount, setMaxDiscount] = useState("");
  const [minSpend, setMinSpend] = useState("");
  const [endDate, setEndDate] = useState("");
  const [terms, setTerms] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPasteBox, setShowPasteBox] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get("paste") === "1") setShowPasteBox(true);
    }
  }, []);
  const [rawPasteText, setRawPasteText] = useState("");
  const [parsing, setParsing] = useState(false);
  const [parseFeedback, setParseFeedback] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<{
    code: string;
    storeName: string;
    storeSlug: string;
  } | null>(null);

  const handleAutoFill = async () => {
    if (!rawPasteText.trim()) return;
    setParsing(true);
    setParseFeedback(null);
    setError(null);
    try {
      const res = await fetch("/api/parse-text", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: rawPasteText }),
      });
      const data = await res.json();
      if (!res.ok) {
        setParseFeedback(data.error ?? "Couldn't extract a code from that text.");
        return;
      }
      const ex = data.extracted;
      if (ex.storeName) setStoreName(ex.storeName);
      if (ex.storeUrl) setStoreUrl(ex.storeUrl);
      if (ex.categorySlug) setCategorySlug(ex.categorySlug);
      if (ex.region) setRegion(ex.region);
      if (ex.code) setCode(ex.code);
      if (ex.title) setTitle(ex.title);
      if (ex.discountType) setDiscountType(ex.discountType);
      if (ex.discountValue != null) setDiscountValue(String(ex.discountValue));
      if (ex.maxDiscount != null) setMaxDiscount(String(ex.maxDiscount));
      if (ex.minSpend != null) setMinSpend(String(ex.minSpend));
      if (ex.endDate) setEndDate(ex.endDate);
      if (ex.terms) setTerms(ex.terms);
      setParseFeedback("Auto-filled fields below — review and tap Save!");
    } catch {
      setParseFeedback("Network error while parsing text.");
    } finally {
      setParsing(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeName,
          storeUrl: storeUrl.trim() || undefined,
          categorySlug,
          region,
          code,
          title,
          discountType,
          discountValue:
            discountType === "free_ship" || !discountValue
              ? null
              : Number.parseFloat(discountValue),
          maxDiscount: maxDiscount ? Number.parseFloat(maxDiscount) : null,
          minSpend: minSpend ? Number.parseFloat(minSpend) : null,
          endDate: endDate || null,
          terms: terms.trim() || null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Please check all required fields.");
        setSubmitting(false);
        return;
      }

      setSubmitted({
        code: data.submission.code,
        storeName: data.submission.storeName,
        storeSlug: data.submission.storeSlug,
      });
      setStoreName("");
      setStoreUrl("");
      setCode("");
      setTitle("");
      setDiscountValue("");
      setMaxDiscount("");
      setMinSpend("");
      setEndDate("");
      setTerms("");
    } catch {
      setError("Network error while saving code.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <TopBar />

      <main className="mx-auto max-w-xl px-3.5 pt-4">
        <div className="mb-4">
          <h1 className="text-base font-bold text-zinc-950 dark:text-zinc-50">
            Save a Promo Code
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Add personal, newsletter, or email promo codes directly into CodeCheck so they&apos;re ready before checkout.
          </p>
        </div>

        {/* Collapsible Paste Email or Text Auto-Fill Box */}
        <section className="mb-4 rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/90">
          <button
            type="button"
            onClick={() => setShowPasteBox((v) => !v)}
            aria-expanded={showPasteBox}
            className="flex w-full items-center justify-between px-4 py-3 text-left"
          >
            <span className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              <Sparkles className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              Paste Email or Text (Auto-Fill)
            </span>
            {showPasteBox ? (
              <ChevronUp className="h-4 w-4 text-zinc-500" />
            ) : (
              <ChevronDown className="h-4 w-4 text-zinc-500" />
            )}
          </button>

          {showPasteBox && (
            <div className="space-y-2.5 border-t border-zinc-100 px-4 py-3 dark:border-zinc-800">
              <textarea
                rows={4}
                value={rawPasteText}
                onChange={(e) => setRawPasteText(e.target.value)}
                placeholder="Paste a promo email or SMS (e.g. 'Best Buy Canada: Use code AUDIO20 for 20% off orders $75+ until Dec 31, 2026')"
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-xs text-zinc-950 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  {parseFeedback ?? "Extracts Store, Code, Discount, Min. Spend & Expiry"}
                </span>
                <button
                  type="button"
                  disabled={parsing || !rawPasteText.trim()}
                  onClick={handleAutoFill}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-zinc-950 px-3 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {parsing ? "Parsing…" : "Auto-Fill"}
                </button>
              </div>
            </div>
          )}
        </section>

        {submitted && (
          <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-200">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div className="text-xs">
              <p className="font-semibold">
                Saved <span className="font-mono">{submitted.code}</span> for{" "}
                {submitted.storeName}
              </p>
              <p className="mt-0.5 opacity-90">
                It&apos;s now live on the{" "}
                <Link
                  href={`/stores/${encodeURIComponent(submitted.storeSlug)}`}
                  className="font-semibold underline"
                >
                  {submitted.storeName} store page
                </Link>
                .
              </p>
            </div>
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
            {error}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="space-y-3.5 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/90"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Store Name *
              </label>
              <input
                type="text"
                required
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                placeholder="e.g. Best Buy Canada"
                className="h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-950 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Promo Code *
              </label>
              <input
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="e.g. SAVE20"
                className="h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 font-mono text-sm uppercase text-zinc-950 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Short Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. 20% off sitewide on orders $50+"
              className="h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-950 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Category *
              </label>
              <select
                value={categorySlug}
                onChange={(e) => setCategorySlug(e.target.value)}
                className="h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-950 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50"
              >
                {CATEGORIES_LIST.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Region *
              </label>
              <select
                value={region}
                onChange={(e) => setRegion(e.target.value as Region)}
                className="h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-950 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50"
              >
                <option value="CA">Canada (CA)</option>
                <option value="US">United States (US)</option>
                <option value="Global">Global</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Discount Type *
              </label>
              <select
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value as DiscountType)}
                className="h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-950 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50"
              >
                <option value="percent">% Off</option>
                <option value="fixed">$ Off</option>
                <option value="free_ship">Free Shipping</option>
                <option value="bogo">BOGO</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Discount Value
              </label>
              <input
                type="number"
                step="any"
                min="0"
                disabled={discountType === "free_ship"}
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                placeholder={discountType === "percent" ? "e.g. 20" : "e.g. 15"}
                className="h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-950 focus:border-emerald-500 focus:bg-white focus:outline-none disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Min. Spend ($)
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={minSpend}
                onChange={(e) => setMinSpend(e.target.value)}
                placeholder="50"
                className="h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-950 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Max Cap ($)
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={maxDiscount}
                onChange={(e) => setMaxDiscount(e.target.value)}
                placeholder="100"
                className="h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-950 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Expiry Date
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 text-sm text-zinc-950 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Store URL (optional)
            </label>
            <input
              type="url"
              value={storeUrl}
              onChange={(e) => setStoreUrl(e.target.value)}
              placeholder="https://www.example.com"
              className="h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-950 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Terms &amp; Exclusions (optional)
            </label>
            <textarea
              rows={2}
              value={terms}
              onChange={(e) => setTerms(e.target.value)}
              placeholder="e.g. Excludes gift cards and clearance items."
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-sm text-zinc-950 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white transition hover:bg-emerald-700 active:scale-[0.99] disabled:opacity-60"
          >
            <Send className="h-4 w-4" />
            {submitting ? "Saving…" : "Save Promo Code"}
          </button>
        </form>
      </main>
    </>
  );
}
