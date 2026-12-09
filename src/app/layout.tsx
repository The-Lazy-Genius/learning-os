import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Nav } from "@/components/Nav";
import { BRAND } from "@/lib/brand";
import "./globals.css";

const bricolage = localFont({ src: "./fonts/BricolageGrotesque-Medium.ttf", variable: "--font-bricolage", weight: "500", display: "swap" });
const inter = localFont({ src: "./fonts/InterVariable.woff2", variable: "--font-inter", weight: "100 900", display: "swap" });
// All fonts are bundled locally, so the app works offline.
const instrument = localFont({
  src: [
    { path: "./fonts/instrument-serif-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/instrument-serif-latin-400-italic.woff2", weight: "400", style: "italic" },
  ],
  variable: "--font-instrument",
  display: "swap",
});
const jetbrains = localFont({
  src: [
    { path: "./fonts/jetbrains-mono-latin-400-normal.woff2", weight: "400" },
    { path: "./fonts/jetbrains-mono-latin-500-normal.woff2", weight: "500" },
  ],
  variable: "--font-jetbrains",
  display: "swap",
});

export const metadata: Metadata = {
  title: `${BRAND.product} — ${BRAND.owner}`,
  description: "A tutor that gives fewer answers, so learners can work without it.",
};

export const viewport: Viewport = { themeColor: "#0b0707" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${bricolage.variable} ${inter.variable} ${instrument.variable} ${jetbrains.variable}`}>
      <body className="min-h-screen">
        <div className="grain" aria-hidden />
        <div className="flex min-h-screen">
          <Nav />
          <main className="flex-1 min-w-0 px-6 md:px-10 py-8">{children}</main>
        </div>
      </body>
    </html>
  );
}
