import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { AppProviders } from "@/components/AppProviders";
import { BottomNav } from "@/components/BottomNav";
import { ReturnFeedbackPrompt } from "@/components/ReturnFeedbackPrompt";

const inter = Inter({ subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: "CodeCheck — Verified Coupon Codes",
  description:
    "Fast, minimalist, mobile-first coupon codes with live verification rates and expiry tracking. No ads, no pop-ups, no login required.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "CodeCheck",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#09090b" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.className} min-h-dvh antialiased`}>
        <AppProviders>
          <div className="min-h-dvh pb-20 md:pb-10">{children}</div>
          <ReturnFeedbackPrompt />
          <BottomNav />
        </AppProviders>
      </body>
    </html>
  );
}
