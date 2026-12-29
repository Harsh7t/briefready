import type { Metadata, Viewport } from "next";
import { Barlow, Charis_SIL } from "next/font/google";
import "./globals.css";

// Both are SIL Open Font License. Next.js downloads them at build time and serves them from our own site.
const sans = Barlow({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--sans" });
const serif = Charis_SIL({ subsets: ["latin"], weight: ["400", "700"], variable: "--serif" });

export const metadata: Metadata = {
  title: "BriefReady: see what your client said, and what they didn’t",
  description: "Paste a client’s message. See what is confirmed, unclear and missing, get the questions to send back, and copy an editable brief.",
};
export const viewport: Viewport = { themeColor: "#151514" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable}`}>
      <body>{children}</body>
    </html>
  );
}
