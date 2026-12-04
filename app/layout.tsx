import type { Metadata, Viewport } from "next";
import { DM_Sans, Manrope } from "next/font/google";
import "./globals.css";

const dm = DM_Sans({ subsets: ["latin"], variable: "--font-dm", display: "swap" });
const manrope = Manrope({ subsets: ["latin"], variable: "--font-man", display: "swap" });

export const metadata: Metadata = {
  title: "LockZen — Password Manager",
  description: "Zero-knowledge vault for website logins",
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#5b3fe0", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="en" className={`${dm.variable} ${manrope.variable}`}><body>{children}</body></html>);
}
