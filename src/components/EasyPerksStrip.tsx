"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Copy, ExternalLink, Search, Sparkles } from "lucide-react";
import type { StoreDTO, StorePerkDTO } from "@/lib/types";
import { buildEmailAlias, buildPerkFallbackSearchUrl } from "@/lib/utils";
import { useApp } from "./AppProviders";

interface EasyPerksStripProps {
  store: StoreDTO;
  perks: StorePerkDTO[];
}

function getPerkEmoji(type: StorePerkDTO["perkType"]): string {
  switch (type) {
    case "student":
      return "🎓";
    case "email_signup":
      return "✉️";
    case "sms_signup":
      return "💬";
    case "first_app":
      return "📱";
    case "membership_epp":
      return "🏢";
    case "birthday":
      return "🎂";
    default:
      return "✨";
  }
}

function getPerkTitle(perk: StorePerkDTO): string {
  switch (perk.perkType) {
    case "student":
      return `Student (${perk.provider})`;
    case "email_signup":
      return "Email Signup";
    case "sms_signup":
      return "SMS Signup";
    case "first_app":
      return "First App";
    case "membership_epp":
      return perk.provider;
    case "birthday":
      return "Birthday";
    default:
      return perk.provider;
  }
}

export function EasyPerksStrip({ store, perks }: EasyPerksStripProps) {
  const { myPerks, setMyPerks, isPerkEligible } = useApp();
  const [activeEmailPerk, setActiveEmailPerk] = useState<StorePerkDTO | null>(null);
  const [copiedAlias, setCopiedAlias] = useState(false);

  const visiblePerks = perks.filter((p) => isPerkEligible(p));
  const alias = buildEmailAlias(myPerks.baseEmail, store.slug);

  const handleCopyAlias = async () => {
    if (!alias) return;
    try {
      await navigator.clipboard?.writeText(alias);
    } catch {
      // ignore
    }
    setCopiedAlias(true);
    setTimeout(() => setCopiedAlias(false), 2200);
  };

  // Unseeded dynamic store: show compact 1-tap zero-cost fallback link
  if (perks.length === 0) {
    return (
      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-zinc-100 pt-2.5 dark:border-zinc-800">
        <a
          href={buildPerkFallbackSearchUrl(store.name)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
        >
          <Search className="h-3.5 w-3.5" />
          Check Student &amp; Signup Perks
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    );
  }

  if (visiblePerks.length === 0) return null;

  return (
    <div className="mt-2.5 border-t border-zinc-100 pt-2.5 dark:border-zinc-800">
      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5">
        {visiblePerks.map((perk) => {
          const isEmailOrSms =
            perk.perkType === "email_signup" || perk.perkType === "sms_signup";

          if (isEmailOrSms) {
            return (
              <button
                key={perk.id}
                type="button"
                onClick={() =>
                  setActiveEmailPerk((cur) => (cur?.id === perk.id ? null : perk))
                }
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5 text-xs font-semibold text-emerald-900 transition hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-200"
              >
                <span>{getPerkEmoji(perk.perkType)}</span>
                <span>
                  {getPerkTitle(perk)}: {perk.discountSummary} →
                </span>
              </button>
            );
          }

          return (
            <a
              key={perk.id}
              href={perk.claimUrl}
              target="_blank"
              rel="noopener noreferrer"
              title={perk.stackableNote ?? perk.discountSummary}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-semibold text-zinc-800 transition hover:border-emerald-300 hover:text-emerald-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:border-emerald-800 dark:hover:text-emerald-300"
            >
              <span>{getPerkEmoji(perk.perkType)}</span>
              <span>
                {getPerkTitle(perk)}: {perk.discountSummary} →
              </span>
            </a>
          );
        })}
      </div>

      {/* Compact Email Signup Alias Helper Popover */}
      {activeEmailPerk && (
        <div className="mt-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3 dark:border-emerald-900/60 dark:bg-emerald-950/30">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              {getPerkEmoji(activeEmailPerk.perkType)} {activeEmailPerk.discountSummary}
            </p>
            <button
              type="button"
              onClick={() => setActiveEmailPerk(null)}
              className="text-[11px] font-medium text-zinc-500 hover:text-zinc-800 dark:text-zinc-400"
            >
              Close
            </button>
          </div>

          {!alias ? (
            <div className="mt-2 flex gap-1.5">
              <input
                type="email"
                value={myPerks.baseEmail}
                onChange={(e) =>
                  setMyPerks({ ...myPerks, baseEmail: e.target.value })
                }
                placeholder="Enter base email (e.g. alex@gmail.com) for +alias..."
                className="h-8 flex-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs text-zinc-950 focus:border-emerald-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
              />
            </div>
          ) : (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyAlias}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 font-mono text-[11px] font-semibold text-white hover:bg-emerald-700"
              >
                {copiedAlias ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Copied Alias ✓
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy Alias ({alias})
                  </>
                )}
              </button>
            </div>
          )}

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <a
              href={activeEmailPerk.claimUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-zinc-950 px-3 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950"
            >
              Open Signup Page
              <ExternalLink className="h-3 w-3" />
            </a>

            <Link
              href="/submit?paste=1"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-300 bg-white px-3 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
            >
              <Sparkles className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
              Paste Received Code
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
