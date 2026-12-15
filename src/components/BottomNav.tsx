"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bookmark, PlusCircle, Scale, Store, Tag } from "lucide-react";
import { useApp } from "./AppProviders";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/", label: "Browse", icon: Tag },
  { href: "/compare", label: "Compare", icon: Scale },
  { href: "/stores", label: "Stores", icon: Store },
  { href: "/saved", label: "Saved", icon: Bookmark },
  { href: "/submit", label: "Submit", icon: PlusCircle },
];

export function BottomNav() {
  const pathname = usePathname();
  const { savedCouponIds, pinnedStoreDomains } = useApp();
  const savedTotal = savedCouponIds.length + pinnedStoreDomains.length;

  return (
    <nav
      aria-label="Primary navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200 bg-white/95 backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/95 pb-safe md:hidden"
    >
      <div className="mx-auto grid max-w-lg grid-cols-5">
        {TABS.map(({ href, label, icon: Icon }) => {
          const isActive =
            href === "/"
              ? pathname === "/"
              : pathname === href || pathname.startsWith(`${href}/`);

          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "relative flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium transition-colors",
                isActive
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              )}
            >
              <span className="relative">
                <Icon className="h-5 w-5" strokeWidth={isActive ? 2.25 : 1.75} />
                {href === "/saved" && savedTotal > 0 && (
                  <span className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-600 px-1 text-[10px] font-semibold text-white">
                    {savedTotal > 9 ? "9+" : savedTotal}
                  </span>
                )}
              </span>
              <span>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
