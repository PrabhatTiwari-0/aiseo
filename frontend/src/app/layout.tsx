import { VisitCounter } from "@/components/VisitCounter";
import { site } from "@/lib/site";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Unbounded } from "next/font/google";
import { BrandSplash } from "@/components/brand/BrandSplash";
import { THEME_BOOT_SCRIPT } from "@/lib/theme";
import "./globals.css";

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

// Display: wide, signage-like letters for headlines and big numbers (the market's lit signs).
const unbounded = Unbounded({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-display",
  display: "swap",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F6F5FB" },
    { media: "(prefers-color-scheme: dark)", color: "#07090F" },
  ],
};

export const metadata: Metadata = {
  metadataBase: site,
  openGraph: {
    siteName: "OpticGEO",
    type: "website",
    images: [{ url: "/api/social", width: 1200, height: 630, alt: "Does AI recommend your business?" }],
  },
  twitter: { card: "summary_large_image" },
  title: "OpticGEO — Generative Engine Optimization & AI Search Visibility",
  description:
    "Audit AI crawler readiness, measure brand share-of-voice across Gemini, Perplexity, and ChatGPT Search, and deploy schema and llms.txt fixes.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
      className={`${geist.variable} ${unbounded.variable} ${geistMono.variable}`}
    >
      <head>
        {/* eslint-disable-next-line react/no-danger */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-canvas font-sans text-ink antialiased ">
        <VisitCounter />
        <BrandSplash />
        {children}
      </body>
    </html>
  );
}
