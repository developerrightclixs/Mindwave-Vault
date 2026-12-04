"use client";
import { useMemo, useState } from "react";
import { FileUp, X } from "lucide-react";
import { parseTable, toISODate } from "@/lib/csv";
import type { Item } from "@/lib/types";
import { hostOf, safeHref, useEsc } from "./ui";

type Mode = "auto" | "websites" | "accounts";
type M = Record<string, number>;
const FIELDS: Record<"websites" | "accounts", { k: string; label: string; req?: boolean; rx: RegExp[] }[]> = {
  websites: [
    { k: "hostPass", label: "Hosting password", rx: [/host.*pass/i] },
    { k: "hostUser", label: "Hosting account (email)", rx: [/host.*(name|user|email|id)/i] },
    { k: "password", label: "Password", req: true, rx: [/updated.*pass|new.*pass/i, /pass/i] },
    { k: "url", label: "Website URL", req: true, rx: [/url/i, /domain|link/i, /website|site/i] },
    { k: "username", label: "Site username", rx: [/user|login|email/i, /current/i] },
    { k: "changedAt", label: "Password changed date", rx: [/date/i] },
    { k: "status", label: "Status", rx: [/status/i] },
    { k: "expiresAt", label: "Expiry date", rx: [/expir/i] },
  ],
  accounts: [
    { k: "username", label: "Email / username", req: true, rx: [/email|user|login|id/i] },
    { k: "password", label: "Password", req: true, rx: [/pass/i] },
    { k: "title", label: "Name (optional)", rx: [/service|name|title/i] },
    { k: "kind", label: "Type (optional)", rx: [/kind|type|categ/i] },
    { k: "url", label: "Login URL (optional)", rx: [/url|link/i] },
  ],
};

const clean = (s?: string) => { const v = (s ?? "").trim(); return v === "-" || v === "—" ? "" : v; };
const kindOf = (s: string) =>
  /e-?mail\s*$|working id|^(dev|personal|main|support|company|team|admin)\b/i.test(s.trim()) ? "Email"
  : /hostinger|spaceship|hosting|cpanel|godaddy|namecheap|bluehost|siteground/i.test(s) ? "Hosting" : "Service";
const titleOf = (s: string) => s.replace(/\s*e-?mail\s*$/i, "").trim() || s.trim();
const isPwHeader = (s: string) => /^[A-Za-z ]{0,30}pass(word)?$/i.test(s.trim());

function guessMap(headers: string[], mode: "websites" | "accounts"): M {
  const used = new Set<number>(); const g: M = {};
  for (const f of FIELDS[mode])
    for (const rx of f.rx) {
      const i = headers.findIndex((h, ix) => !used.has(ix) && rx.test(h) && (f.k !== "url" || !/pass/i.test(h)));
      if (i >= 0) { g[f.k] = i; used.add(i); break; }
    }
  return g;
}

type Ctx = { add: Item[]; seenSites: Set<string>; seenAcc: Set<string>; hostMap: Map<string, string>; now: number; skipped: number; sections: Map<string, number> };
const newCtx = (items: Item[]): Ctx => ({
  add: [], skipped: 0, now: Date.now(), sections: new Map(),
  seenSites: new Set(items.filter((i) => i.type === "website").map((i) => hostOf(i.url))),
  seenAcc: new Set(items.filter((i) => i.type === "account").map((a) => `${a.title}|${a.username}`.toLowerCase())),
  hostMap: new Map(items.filter((i) => i.type === "account").map((a) => [`${a.username.toLowerCase()}|${a.password}`, a.id])),
});
const count = (c: Ctx, s: string) => c.sections.set(s, (c.sections.get(s) || 0) + 1);

function addSite(c: Ctx, r: string[], m: M, section: string) {
  const g = (k: string) => (m[k] === undefined || m[k] < 0 ? "" : clean(r[m[k]]));
  const raw = g("url");
  if (!raw || raw.includes("@") || /\s/.test(raw) || !safeHref(raw)) { c.skipped++; return; }
  const url = safeHref(raw), h = hostOf(url);
  if (c.seenSites.has(h)) { c.skipped++; return; } c.seenSites.add(h);
  let hostingId = "";
  const hu = g("hostUser"), hp = g("hostPass");
  if (hu) {
    const k = `${hu.toLowerCase()}|${hp}`;
    if (!c.hostMap.has(k)) {
      const acc: Item = { id: crypto.randomUUID(), type: "account", kind: "Hosting", title: hu, username: hu, password: hp, url: "", notes: "", favorite: false, createdAt: c.now, updatedAt: c.now };
      c.add.push(acc); c.hostMap.set(k, acc.id);
    }
    hostingId = c.hostMap.get(k)!;
  }
  c.add.push({ id: crypto.randomUUID(), type: "website", title: h, url, username: g("username"), password: g("password"), notes: "", favorite: false,
    createdAt: c.now, updatedAt: c.now, status: g("status"), changedAt: toISODate(g("changedAt")), expiresAt: toISODate(g("expiresAt")), hostingId });
  count(c, section);
}
function addAcc(c: Ctx, u: string, p: string, title: string, kind: string, url: string, section: string) {
  if (!u || !p) { c.skipped++; return; }
  const k = `${title}|${u}`.toLowerCase();
  if (c.seenAcc.has(k)) { c.skipped++; return; } c.seenAcc.add(k);
  c.add.push({ id: crypto.randomUUID(), type: "account", title, username: u, password: p, url: safeHref(url), notes: "", favorite: false, createdAt: c.now, updatedAt: c.now, kind });
  count(c, section);
}

/** Whole-sheet scan: tracker header rows switch to "websites"; "<name> | Password" header rows switch to an account block. */
function smartBuild(rows: string[][], items: Item[]) {
  const c = newCtx(items);
  let state: "none" | "sites" | "acc" = "none";
  let wm: M = {}; let uCol = 0, pCol = 1; let section = "";
  for (const r of rows) {
    const idx = r.map((v, i) => (v.trim() ? i : -1)).filter((i) => i >= 0);
    if (idx.length >= 3 && r.some((x) => /url/i.test(x)) && r.some((x) => /pass/i.test(x))) { // tracker header
      wm = guessMap(r, "websites"); state = "sites"; section = "Website tracker"; continue;
    }
    if (idx.length >= 2 && isPwHeader(r[idx[1]]) && !/url/i.test(r[idx[0]]) && r[idx[0]].length < 40) { // account block header
      state = "acc"; uCol = idx[0]; pCol = idx[1]; section = r[idx[0]].trim(); continue;
    }
    if (state === "sites") addSite(c, r, wm, section);
    else if (state === "acc") addAcc(c, clean(r[uCol]), clean(r[pCol]), titleOf(section), kindOf(section), "", section);
  }
  return c;
}

export default function Importer({ items, onImport, onClose }: { items: Item[]; onImport: (add: Item[], summary: string) => void; onClose: () => void }) {
  useEsc(onClose);
  const [mode, setMode] = useState<Mode>("auto");
  const [text, setText] = useState("");
  const [hasHeader, setHasHeader] = useState(true);
  const [map, setMap] = useState<M>({});

  const rows = useMemo(() => parseTable(text), [text]);
  const hIdx = useMemo(() => (!hasHeader ? -1 : Math.max(0, rows.slice(0, 10).findIndex((r) => r.filter((x) => x.trim()).length >= 3))), [rows, hasHeader]);
  const headers = useMemo(() => {
    const w = Math.max(0, ...rows.slice(0, 50).map((r) => r.length));
    return Array.from({ length: w }, (_, i) => (hIdx >= 0 && rows[hIdx]?.[i]?.trim()) || `Column ${String.fromCharCode(65 + (i % 26))}`);
  }, [rows, hIdx]);
  const data = useMemo(() => rows.slice(hIdx + 1), [rows, hIdx]);
  const manual = mode === "auto" ? "websites" : mode;

  const guess = useMemo(() => {
    const g = mode === "auto" ? {} : guessMap(headers, manual);
    if (hIdx < 0 && mode === "accounts") { g.username = 0; g.password = 1; }
    return g;
  }, [headers, mode, hIdx, manual]);
  const m: M = { ...guess, ...map };

  const result = useMemo(() => {
    if (mode === "auto") return smartBuild(rows, items);
    const c = newCtx(items);
    if (mode === "websites") for (const r of data) addSite(c, r, m, "Websites");
    else {
      let section = "";
      for (const r of data) {
        const u = clean(r[m.username]), p = clean(r[m.password]), rawP = r[m.password] ?? "";
        if (u && isPwHeader(rawP)) { section = u; continue; }
        const t = m.title >= 0 && m.title !== undefined ? clean(r[m.title]) : "";
        addAcc(c, u, p, t || (section ? titleOf(section) : u.includes("@") ? u.split("@")[1] : u), (m.kind >= 0 && m.kind !== undefined ? clean(r[m.kind]) : "") || kindOf(section || t),
          m.url >= 0 && m.url !== undefined ? clean(r[m.url]) : "", section || "Accounts");
      }
    }
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, data, JSON.stringify(m), mode, items]);

  const sites = result.add.filter((i) => i.type === "website").length;
  const hostAccs = result.add.filter((i) => i.type === "account" && i.kind === "Hosting" && i.title === i.username).length;
  const accs = result.add.filter((i) => i.type === "account").length;

  const sel = (k: string) => (
    <select value={m[k] ?? -1} onChange={(e) => setMap({ ...map, [k]: +e.target.value })}>
      <option value={-1}>— none —</option>{headers.map((h, i) => <option key={i} value={i}>{h}</option>)}</select>);
  const pick = (md: Mode) => { setMode(md); setMap({}); setHasHeader(md !== "accounts"); };

  return (
    <div className="ov" onMouseDown={(e) => e.target === e.currentTarget && onClose()}><div className="modal wide">
      <div className="mh"><span style={{ width: 32 }} /><h3>Import from spreadsheet</h3><button onClick={onClose} aria-label="Close"><X size={18} /></button></div>
      <div className="seg">
        <button className={mode === "auto" ? "on" : ""} onClick={() => pick("auto")}>Whole sheet (auto)</button>
        <button className={mode === "websites" ? "on" : ""} onClick={() => pick("websites")}>Tracker only</button>
        <button className={mode === "accounts" ? "on" : ""} onClick={() => pick("accounts")}>Accounts only</button></div>
      <p className="muted small" style={{ margin: "10px 0" }}>
        {mode === "auto" ? "In Google Sheets press Ctrl+A, Ctrl+C on the whole tab, then paste below. LockZen finds the website tracker and every email / hosting / Trello / Envato block by itself, and links websites to their hosting accounts."
          : mode === "websites" ? "Paste the tracker rows. Hosting accounts are created and linked automatically."
          : "Paste a two-column block (email + password). Header rows like “Trello Email | Trello Password” set the name."}
        {" "}Everything is parsed in your browser and encrypted before it is saved.</p>
      <textarea className="inp" placeholder="Paste copied cells here…" value={text} onChange={(e) => setText(e.target.value)} style={{ minHeight: 110, fontFamily: "monospace", fontSize: 12 }} />
      <label className="btn ghost" style={{ marginTop: 8 }}><FileUp size={16} /> Upload CSV<input type="file" accept=".csv,.tsv,.txt" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) setText(await f.text()); }} /></label>
      {rows.length > 0 && (<>
        {mode !== "auto" && (<>
          <label className="chk"><input type="checkbox" checked={hasHeader} onChange={(e) => { setHasHeader(e.target.checked); setMap({}); }} /> First row is a header</label>
          <div className="g2 maps">{FIELDS[manual].map((f) => <div className="field" key={f.k}><label>{f.label}{f.req && " *"}</label><div className="inp">{sel(f.k)}</div></div>)}</div></>)}
        <div className="ok">Ready: {sites} websites · {hostAccs} hosting accounts from the tracker · {accs - hostAccs} other accounts
          {result.skipped ? ` · ${result.skipped} rows skipped (blank, duplicate or headings)` : ""}</div>
        {mode === "auto" && result.sections.size > 0 && <div className="mini" style={{ marginBottom: 12 }}>{[...result.sections].map(([s, n]) => <span key={s} className="badge plain">{s} · {n}</span>)}</div>}
        <button className="btn block" disabled={!result.add.length} onClick={() => onImport(result.add, `Imported ${result.add.length} items`)}>Import {result.add.length} items</button>
      </>)}
    </div></div>
  );
}
