import { VisitCounter } from "@/components/VisitCounter";
import { site } from "@/lib/site";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { THEME_BOOT_SCRIPT } from "@/lib/theme";
import "./globals.css";
import "./product.css";

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F7F8F4" },
    { media: "(prefers-color-scheme: dark)", color: "#101817" },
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
    "Check AI readiness, search metadata, accessibility, mobile markup and social previews. Get specific fixes and track live answers with connected engines.",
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
      className={`${geist.variable} ${geistMono.variable}`}
    >
      <head>
        {/* eslint-disable-next-line react/no-danger */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-canvas font-sans text-ink antialiased ">
        <VisitCounter />
        {children}
      </body>
    </html>
  );
}
