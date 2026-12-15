"use client";

import { createPortal } from "react-dom";
import { Award, Mail, X } from "lucide-react";
import { useApp } from "./AppProviders";
import { buildEmailAlias, cn } from "@/lib/utils";

interface MyPerksModalProps {
  open: boolean;
  onClose: () => void;
}

export function MyPerksModal({ open, onClose }: MyPerksModalProps) {
  const { myPerks, setMyPerks } = useApp();

  if (!open || typeof document === "undefined") return null;

  const sampleAlias = buildEmailAlias(myPerks.baseEmail, "nike");

  const toggle = (key: "student" | "emailSms" | "firstApp" | "membershipsEpp" | "birthday") => {
    setMyPerks({ ...myPerks, [key]: !myPerks[key] });
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="My Perks eligibility profile"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-zinc-200 bg-white p-5 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold text-zinc-950 dark:text-zinc-50">
              <Award className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              My Perks &amp; Eligibility
            </h2>
            <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
              Stored locally on this device · Never sent to any server.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close My Perks"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {/* Student Toggle + Sub-toggles */}
          <div className="rounded-2xl border border-zinc-200 p-3 dark:border-zinc-800">
            <label className="flex cursor-pointer items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                🎓 Student Discounts
              </span>
              <input
                type="checkbox"
                checked={myPerks.student}
                onChange={() => toggle("student")}
                className="h-4 w-4 accent-emerald-600"
              />
            </label>
            {myPerks.student && (
              <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-zinc-100 pt-2.5 dark:border-zinc-800">
                {(
                  [
                    ["unidays", "UNiDAYS"],
                    ["studentBeans", "Student Beans"],
                    ["spc", "SPC / SPC+"],
                    ["directSchool", "School Email"],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() =>
                      setMyPerks({
                        ...myPerks,
                        studentProviders: {
                          ...myPerks.studentProviders,
                          [k]: !myPerks.studentProviders[k],
                        },
                      })
                    }
                    className={cn(
                      "rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition",
                      myPerks.studentProviders[k]
                        ? "border-emerald-500/40 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                        : "border-zinc-200 bg-zinc-50 text-zinc-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-400"
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Email / SMS Signups */}
          <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-zinc-200 p-3 dark:border-zinc-800">
            <div>
              <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                ✉️ Email / SMS Signups
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                10–20% off first-order welcome promos
              </p>
            </div>
            <input
              type="checkbox"
              checked={myPerks.emailSms}
              onChange={() => toggle("emailSms")}
              className="h-4 w-4 accent-emerald-600"
            />
          </label>

          {/* First App Order */}
          <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-zinc-200 p-3 dark:border-zinc-800">
            <div>
              <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                📱 First App Order
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                App-exclusive first purchase discounts
              </p>
            </div>
            <input
              type="checkbox"
              checked={myPerks.firstApp}
              onChange={() => toggle("firstApp")}
              className="h-4 w-4 accent-emerald-600"
            />
          </label>

          {/* Memberships & EPP */}
          <div className="rounded-2xl border border-zinc-200 p-3 dark:border-zinc-800">
            <label className="flex cursor-pointer items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                🏢 Memberships &amp; EPP
              </span>
              <input
                type="checkbox"
                checked={myPerks.membershipsEpp}
                onChange={() => toggle("membershipsEpp")}
                className="h-4 w-4 accent-emerald-600"
              />
            </label>
            {myPerks.membershipsEpp && (
              <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-zinc-100 pt-2.5 dark:border-zinc-800">
                {(
                  [
                    ["caaAaa", "CAA / AAA"],
                    ["employerEpp", "Employer EPP"],
                    ["costco", "Costco"],
                    ["prime", "Prime"],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() =>
                      setMyPerks({
                        ...myPerks,
                        membershipProviders: {
                          ...myPerks.membershipProviders,
                          [k]: !myPerks.membershipProviders[k],
                        },
                      })
                    }
                    className={cn(
                      "rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition",
                      myPerks.membershipProviders[k]
                        ? "border-emerald-500/40 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                        : "border-zinc-200 bg-zinc-50 text-zinc-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-400"
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Birthday Perks */}
          <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-zinc-200 p-3 dark:border-zinc-800">
            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              🎂 Birthday Perks
            </span>
            <input
              type="checkbox"
              checked={myPerks.birthday}
              onChange={() => toggle("birthday")}
              className="h-4 w-4 accent-emerald-600"
            />
          </label>

          {/* Optional Base Email for 1-Tap Alias Helper */}
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
              <Mail className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              Base Email for 1-Tap Signup Aliases (optional)
            </label>
            <input
              type="email"
              value={myPerks.baseEmail}
              onChange={(e) => setMyPerks({ ...myPerks, baseEmail: e.target.value })}
              placeholder="alex@gmail.com"
              className="mt-2 h-9 w-full rounded-xl border border-zinc-200 bg-white px-3 text-xs text-zinc-950 focus:border-emerald-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
            />
            <p className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
              {sampleAlias
                ? `Generates clean aliases like ${sampleAlias} locally so you can filter/unsubscribe anytime.`
                : "Stored strictly in localStorage — never leaves your device."}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 h-10 w-full rounded-xl bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-700"
        >
          Done
        </button>
      </div>
    </div>,
    document.body
  );
}
