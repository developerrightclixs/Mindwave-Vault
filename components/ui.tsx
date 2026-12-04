"use client";
import { useEffect } from "react";
import { ShieldCheck } from "lucide-react";
import { strength } from "@/lib/crypto";
import type { Item } from "@/lib/types";

export const hue = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
export const normUrl = (u: string) => (/^https?:\/\//i.test(u.trim()) ? u.trim() : u.trim() ? "https://" + u.trim() : "");
export const safeHref = (u: string) => {
  try { const x = new URL(normUrl(u)); return /^https?:$/.test(x.protocol) && x.hostname.includes(".") ? x.href : ""; } catch { return ""; }
};
export const hostOf = (u: string) => { try { return new URL(normUrl(u)).hostname.replace(/^www\./, ""); } catch { return u; } };
export const fmt = (t: number) => new Date(t).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
export const fmtDay = (s?: string) => (s ? new Date(s + "T00:00").toLocaleDateString(undefined, { dateStyle: "medium" }) : "—");
export const label = (i: Item) => (i.type === "website" ? hostOf(i.url || i.title) : i.title);

export function daysLeft(exp?: string) {
  if (!exp) return null;
  return Math.ceil((new Date(exp + "T00:00").getTime() - Date.now()) / 86_400_000);
}

let clipTimer: ReturnType<typeof setTimeout>;
export function copy(text: string, flash: (m: string) => void, what: string) {
  navigator.clipboard.writeText(text).then(() => {
    flash(`${what} copied · clears in 20s`);
    clearTimeout(clipTimer);
    clipTimer = setTimeout(() => navigator.clipboard.writeText("").catch(() => {}), 20_000);
  }).catch(() => flash("Copy failed"));
}

export const Logo = ({ size = 40 }: { size?: number }) => <ShieldCheck size={size} strokeWidth={1.6} />;
export const Avatar = ({ title, size = 40 }: { title: string; size?: number }) => (
  <div className="ico" style={{ background: `hsl(${hue(title)} 58% 50%)`, width: size, height: size, fontSize: size * 0.42 }}>
    {(title[0] || "?").toUpperCase()}</div>
);
export function Meter({ pw }: { pw: string }) {
  const s = strength(pw);
  const col = ["", "#ef4444", "#f59e0b", "#84cc16", "#22c55e"][s.score];
  return <div className="meter">{[1, 2, 3, 4].map((i) => <i key={i} style={i <= s.score ? { background: col } : undefined} />)}<span style={{ color: col }}>{s.label}</span></div>;
}
export function useEsc(fn: () => void) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && fn();
    addEventListener("keydown", h); return () => removeEventListener("keydown", h);
  }, [fn]);
}
