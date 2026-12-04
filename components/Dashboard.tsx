"use client";
import { memo, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { AtSign, Check, Copy, ExternalLink, FileUp, Globe, KeyRound, Lock, LogOut, Plus, Search, Server, Settings as Cog, ShieldCheck, Star, AlertTriangle } from "lucide-react";
import { strength } from "@/lib/crypto";
import type { Item, ItemType } from "@/lib/types";
import { KINDS } from "@/lib/types";
import { Avatar, Logo, Meter, copy, daysLeft, fmtDay, label, safeHref } from "./ui";
import { Details, Editor } from "./Forms";
import Importer from "./Importer";

type View = "sites" | "accounts" | "emails" | "favs" | "settings";

function Badge({ s }: { s?: string }) {
  if (!s) return <span className="muted">—</span>;
  const c = /change|active|ok/i.test(s) ? "ok" : /expire|fail/i.test(s) ? "bad" : "warn";
  return <span className={"badge " + c}>{s}</span>;
}
function Expiry({ d }: { d?: string }) {
  const n = daysLeft(d);
  if (n === null) return <span className="muted">—</span>;
  const c = n < 0 ? "bad" : n <= 30 ? "warn" : "plain";
  return <span className={"exp " + c}>{n < 0 ? `Expired ${-n}d ago` : n === 0 ? "Expires today" : `${n}d left`}</span>;
}

const QA = ({ icon, tip, fn }: { icon: React.ReactNode; tip: string; fn: (e: React.MouseEvent) => void }) => (
  <button className="qa" title={tip} aria-label={tip} onClick={(e) => { e.stopPropagation(); fn(e); }}>{icon}</button>);

const Row = memo(function Row({ it, host, count, onOpen, flash, email }: { it: Item; host?: Item; count: number; onOpen: (id: string) => void; flash: (m: string) => void; email?: boolean }) {
  const web = it.type === "website";
  if (email) return (
    <div className="trow" role="button" tabIndex={0} onClick={() => onOpen(it.id)} onKeyDown={(e) => e.key === "Enter" && onOpen(it.id)}>
      <div className="cell main"><div><b>{it.username || "—"}</b>{it.favorite && <Star size={12} fill="#f5b301" color="#f5b301" style={{ marginLeft: 6 }} />}
        <div className="muted small ell">{it.url ? it.url.replace(/^https?:\/\//, "") : "Email account"}</div></div></div>
      <div className="cell ell hide-s">{it.title || <span className="muted">—</span>}</div>
      <div className="cell hide-m"><span className="badge plain">{it.username.split("@")[1] || "—"}</span></div>
      <div className="cell hide-s muted mono">{it.password ? "••••••••" : "—"}</div><div className="cell hide-m" />
      <div className="cell acts-c">
        {it.username && <QA icon={<Copy size={15} />} tip="Copy email" fn={() => copy(it.username, flash, "Email")} />}
        {it.password && <QA icon={<KeyRound size={15} />} tip="Copy password" fn={() => copy(it.password, flash, "Password")} />}
      </div>
    </div>);
  const href = safeHref(it.url);
  return (
    <div className="trow" role="button" tabIndex={0} onClick={() => onOpen(it.id)} onKeyDown={(e) => e.key === "Enter" && onOpen(it.id)}>
      <div className="cell main"><div><b>{web ? it.url.replace(/^https?:\/\//, "").replace(/\/$/, "") || it.title : it.title}</b>{it.favorite && <Star size={12} fill="#f5b301" color="#f5b301" style={{ marginLeft: 6 }} />}
        {!web && <div className="muted small">{it.kind}</div>}</div></div>
      <div className="cell ell hide-s">{it.username || <span className="muted">—</span>}</div>
      {web ? <div className="cell ell hide-m">{host ? host.username : <span className="muted">—</span>}</div>
        : <div className="cell hide-m"><span className="badge plain">{it.kind}</span></div>}
      {web ? <div className="cell hide-s"><Badge s={it.status} /></div> : <div className="cell hide-s muted">{count ? `${count} site${count > 1 ? "s" : ""}` : "—"}</div>}
      {web ? <div className="cell hide-m"><Expiry d={it.expiresAt} /></div> : <div className="cell hide-m" />}
      <div className="cell acts-c">
        {it.username && <QA icon={<Copy size={15} />} tip="Copy username" fn={() => copy(it.username, flash, "Username")} />}
        {it.password && <QA icon={<KeyRound size={15} />} tip="Copy password" fn={() => copy(it.password, flash, "Password")} />}
        {href && <QA icon={<ExternalLink size={15} />} tip="Open site" fn={() => window.open(href, "_blank", "noopener,noreferrer")} />}
      </div>
    </div>
  );
});

export default function Dashboard({ items, persist, lock, changePw, flash, toast }: {
  items: Item[]; persist: (i: Item[]) => Promise<void>; lock: () => void;
  changePw: (o: string, n: string) => Promise<void>; flash: (m: string) => void; toast: string;
}) {
  const [view, setView] = useState<View>("sites");
  const [q, setQ] = useState(""); const dq = useDeferredValue(q).trim().toLowerCase();
  const [status, setStatus] = useState(""); const [hostF, setHostF] = useState(""); const [kind, setKind] = useState(""); const [domain, setDomain] = useState("");
  const [group, setGroup] = useState(true);
  const [openId, setOpenId] = useState<string | null>(null);
  const [edit, setEdit] = useState<{ it: Item | null; type: ItemType; kind?: string } | null>(null);
  const [imp, setImp] = useState(false);
  const search = useRef<HTMLInputElement>(null);

  const newItem = () => ({ it: null, type: (view === "accounts" || view === "emails" ? "account" : "website") as ItemType, kind: view === "emails" ? "Email" : view === "accounts" ? "Hosting" : undefined });
  const modal = !!(openId || edit || imp);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (modal || /INPUT|TEXTAREA|SELECT/.test(t.tagName) || e.metaKey || e.ctrlKey) return;
      if (e.key === "/") { e.preventDefault(); search.current?.focus(); }
      if (e.key === "n") { e.preventDefault(); setEdit(newItem()); }
    };
    addEventListener("keydown", h); return () => removeEventListener("keydown", h);
  }, [modal, view]);

  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const sites = useMemo(() => items.filter((i) => i.type === "website"), [items]);
  const allAcc = useMemo(() => items.filter((i) => i.type === "account"), [items]);
  const emails = useMemo(() => allAcc.filter((a) => a.kind === "Email"), [allAcc]);
  const accounts = useMemo(() => allAcc.filter((a) => a.kind !== "Email"), [allAcc]);
  const domains = useMemo(() => [...new Set(emails.map((e) => e.username.split("@")[1]).filter(Boolean))].sort(), [emails]);
  const counts = useMemo(() => { const c = new Map<string, number>(); sites.forEach((s) => s.hostingId && c.set(s.hostingId, (c.get(s.hostingId) || 0) + 1)); return c; }, [sites]);
  const stats = useMemo(() => {
    const pw = new Map<string, number>(); items.forEach((i) => i.password && pw.set(i.password, (pw.get(i.password) || 0) + 1));
    return {
      expiring: sites.filter((s) => { const d = daysLeft(s.expiresAt); return d !== null && d <= 30; }).length,
      reused: items.filter((i) => i.password && (pw.get(i.password) || 0) > 1).length,
      weak: items.filter((i) => i.password && strength(i.password).score < 3).length,
    };
  }, [items, sites]);

  const hay = (i: Item) => [i.title, i.username, i.url, i.notes, i.kind, byId.get(i.hostingId || "")?.username].join(" ").toLowerCase();
  const list = useMemo(() => {
    let l = view === "accounts" ? accounts : view === "emails" ? emails : view === "favs" ? items.filter((i) => i.favorite) : sites;
    if (dq) l = l.filter((i) => hay(i).includes(dq));
    if (view === "sites") {
      if (status === "__exp") l = l.filter((s) => { const d = daysLeft(s.expiresAt); return d !== null && d <= 30; });
      else if (status) l = l.filter((s) => s.status === status);
      if (hostF) l = l.filter((s) => (hostF === "__none" ? !s.hostingId : s.hostingId === hostF));
    }
    if (view === "accounts" && kind) l = l.filter((a) => a.kind === kind);
    if (view === "emails" && domain) l = l.filter((a) => a.username.endsWith("@" + domain));
    return [...l].sort((a, b) => label(a).localeCompare(label(b)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, sites, accounts, emails, view, dq, status, hostF, kind, domain]);

  const groups = useMemo(() => {
    if (view !== "sites" || !group) return null;
    const g = new Map<string, Item[]>(); list.forEach((s) => { const k = s.hostingId || ""; g.set(k, [...(g.get(k) || []), s]); });
    return [...g.entries()].sort(([a], [b]) => (byId.get(a)?.username || "~").localeCompare(byId.get(b)?.username || "~"));
  }, [list, view, group, byId]);

  const statuses = useMemo(() => [...new Set(sites.map((s) => s.status).filter(Boolean) as string[])], [sites]);
  const open = openId ? byId.get(openId) : undefined;

  const run = (p: Promise<void>) => p.catch((e) => flash(e.message || "Save failed"));
  function save(it: Item) {
    const next = items.some((x) => x.id === it.id) ? items.map((x) => (x.id === it.id ? it : x)) : [...items, it];
    run(persist(next)); setEdit(null); flash("Saved");
  }
  function remove(id: string) {
    if (!confirm("Delete this item permanently?")) return;
    const next = items.filter((i) => i.id !== id).map((i) => (i.hostingId === id ? { ...i, hostingId: "" } : i));
    run(persist(next)); setOpenId(null); flash("Deleted");
  }
  const toggleFav = (it: Item) => run(persist(items.map((x) => (x.id === it.id ? { ...x, favorite: !x.favorite } : x))));

  const Nav = ({ id, icon, label: l }: { id: View; icon: React.ReactNode; label: string }) => (
    <button className={"nav" + (view === id ? " on" : "")} onClick={() => setView(id)}>{icon}{l}</button>);
  const Rows = ({ l }: { l: Item[] }) => <>{l.map((i) => <Row key={i.id} it={i} host={byId.get(i.hostingId || "")} count={counts.get(i.id) || 0} onOpen={setOpenId} flash={flash} email={view === "emails"} />)}</>;

  return (
    <div className="shell">
      <aside className="side">
        <div className="logo"><Logo size={32} /></div>
        <Nav id="sites" icon={<Globe size={20} />} label="Websites" />
        <Nav id="accounts" icon={<Server size={20} />} label="Accounts" />
        <Nav id="emails" icon={<AtSign size={20} />} label="Emails" />
        <Nav id="favs" icon={<Star size={20} />} label="Favorites" />
        <Nav id="settings" icon={<Cog size={20} />} label="Settings" />
        <div className="sp" />
        <button className="nav" onClick={lock}><Lock size={20} />Lock</button>
      </aside>

      <main className="main">
        {view === "settings" ? <SettingsView items={items} changePw={changePw} lock={lock} flash={flash} onImport={() => setImp(true)} /> : (<>
          <div className="top">
            <div className="inp"><Search size={16} /><input ref={search} placeholder="Search websites, emails, hosting…   ( / )" value={q} onChange={(e) => setQ(e.target.value)} />
              {q && <button onClick={() => setQ("")} aria-label="Clear">✕</button>}</div>
            <button className="btn ghost hide-s" onClick={() => setImp(true)}><FileUp size={16} />Import</button>
            <button className="btn" onClick={() => setEdit(newItem())}><Plus size={16} />Add</button>
          </div>

          {view === "sites" && (
            <div className="stats">
              <div className="stat"><Globe size={18} /><b>{sites.length}</b><span>Websites</span></div>
              <div className="stat"><Server size={18} /><b>{accounts.length}</b><span>Accounts</span></div>
              <div className="stat"><AtSign size={18} /><b>{emails.length}</b><span>Emails</span></div>
              <button className={"stat" + (stats.expiring ? " warn" : "")} onClick={() => setStatus(status === "__exp" ? "" : "__exp")}><AlertTriangle size={18} /><b>{stats.expiring}</b><span>Expiring ≤30d</span></button>
              <div className={"stat" + (stats.reused ? " bad" : "")}><KeyRound size={18} /><b>{stats.reused}</b><span>Reused passwords</span></div>
            </div>)}

          <div className="filters">
            <h2>{view === "favs" ? "Favorites" : view === "accounts" ? "Accounts" : view === "emails" ? "Emails" : "Websites"} <small>{list.length}</small></h2>
            {view === "sites" && (<>
              <select value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option>{statuses.map((s) => <option key={s}>{s}</option>)}<option value="__exp">Expiring ≤30 days</option></select>
              <select value={hostF} onChange={(e) => setHostF(e.target.value)}><option value="">All hosting</option><option value="__none">No hosting</option>{accounts.filter((a) => counts.get(a.id)).map((a) => <option key={a.id} value={a.id}>{a.username}</option>)}</select>
              <label className="chk"><input type="checkbox" checked={group} onChange={(e) => setGroup(e.target.checked)} /> Group by hosting</label></>)}
            {view === "emails" && domains.length > 1 && <div className="chips"><button className={"chip" + (!domain ? " on" : "")} onClick={() => setDomain("")}>All</button>
              {domains.map((d) => <button key={d} className={"chip" + (domain === d ? " on" : "")} onClick={() => setDomain(d)}>{d}</button>)}</div>}
            {view === "accounts" && <div className="chips"><button className={"chip" + (!kind ? " on" : "")} onClick={() => setKind("")}>All</button>
              {KINDS.filter((k) => k !== "Email").map((k) => <button key={k} className={"chip" + (kind === k ? " on" : "")} onClick={() => setKind(k)}>{k}</button>)}</div>}
          </div>

          {list.length === 0 ? (
            <div className="empty"><KeyRound size={34} /><h3>{items.length ? "No matches" : "Your vault is empty"}</h3>
              <p>{items.length ? "Try a different search or filter." : view === "emails" ? "Add an email account, or import your sheet." : "Add a login, or import your Website Tracker spreadsheet."}</p>
              {!items.length && <button className="btn" style={{ marginTop: 14 }} onClick={() => setImp(true)}><FileUp size={16} />Import spreadsheet</button>}</div>
          ) : (
            <div className={"tbl" + (view === "accounts" || view === "emails" ? " acc" : "")}>
              <div className="thead trow"><div>{view === "emails" ? "Email address" : view === "accounts" ? "Account" : "Website"}</div><div className="hide-s">{view === "emails" ? "Used for" : "Username"}</div>
                <div className="hide-m">{view === "emails" ? "Domain" : view === "accounts" ? "Type" : "Hosting account"}</div><div className="hide-s">{view === "emails" ? "Password" : view === "accounts" ? "Used by" : "Status"}</div><div className="hide-m">{view === "accounts" || view === "emails" ? "" : "Expiry"}</div><div /></div>
              {groups ? groups.map(([hid, l]) => (
                <div key={hid} className="grp"><div className="ghead" onClick={() => hid && setOpenId(hid)}><Server size={14} />
                  <b>{hid ? byId.get(hid)?.username : "No hosting linked"}</b><span>{l.length}</span></div><Rows l={l} /></div>
              )) : <Rows l={list} />}
            </div>)}
        </>)}
      </main>

      {open && !edit && <Details it={open} items={items} onClose={() => setOpenId(null)} onEdit={() => setEdit({ it: open, type: open.type, kind: open.kind })} onDelete={() => remove(open.id)} onFav={() => toggleFav(open)} onOpen={setOpenId} flash={flash} />}
      {edit && <Editor it={edit.it} type={edit.type} kind={edit.kind} accounts={accounts} onClose={() => setEdit(null)} onSave={save} />}
      {imp && <Importer items={items} onClose={() => setImp(false)} onImport={(add, msg) => { run(persist([...items, ...add])); setImp(false); flash(msg); }} />}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

function SettingsView({ items, changePw, lock, flash, onImport }: { items: Item[]; changePw: (o: string, n: string) => Promise<void>; lock: () => void; flash: (m: string) => void; onImport: () => void }) {
  const [o, setO] = useState(""); const [n, setN] = useState(""); const [n2, setN2] = useState("");
  const [err, setErr] = useState(""); const [ok, setOk] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setOk("");
    if (n.length < 12 || strength(n).score < 3) return setErr("New password must be at least 12 characters and Good or Strong.");
    if (n !== n2) return setErr("New passwords do not match.");
    setBusy(true);
    try { await changePw(o, n); setOk("Master password changed. Vault re-encrypted."); setO(""); setN(""); setN2(""); flash("Master password updated"); }
    catch (e: any) { setErr(e.message); }
    setBusy(false);
  }
  return (<>
    <div className="filters"><h2>Settings</h2></div>
    <div className="profile"><div className="avatar"><ShieldCheck size={26} /></div><div><b>Team Vault</b><div className="muted">{items.length} items · AES-256-GCM · zero-knowledge</div></div></div>
    <div className="panel"><h3>Import</h3><p className="muted" style={{ marginBottom: 12 }}>Bring in your Website Tracker or account lists from Google Sheets.</p>
      <button className="btn ghost" onClick={onImport}><FileUp size={16} />Import from spreadsheet</button></div>
    <form className="panel" onSubmit={submit}>
      <h3>Change master password</h3>
      {err && <div className="err">{err}</div>}{ok && <div className="ok">{ok}</div>}
      <div className="field"><label>Current password</label><div className="inp"><input type="password" autoComplete="current-password" value={o} onChange={(e) => setO(e.target.value)} /></div></div>
      <div className="field"><label>New password</label><div className="inp"><input type="password" autoComplete="new-password" value={n} onChange={(e) => setN(e.target.value)} /></div><Meter pw={n} /></div>
      <div className="field"><label>Confirm new password</label><div className="inp"><input type="password" autoComplete="new-password" value={n2} onChange={(e) => setN2(e.target.value)} /></div></div>
      <button className="btn" disabled={busy || !o || !n}>{busy ? "Re-encrypting…" : <><Check size={16} />Update password</>}</button>
    </form>
    <div className="panel"><h3>Security</h3>
      <p className="muted" style={{ lineHeight: 1.6, marginBottom: 12 }}>Auto-locks after 5 minutes idle. Copied passwords clear after 20 seconds. Sessions expire after 8 hours. Shortcuts: <kbd>/</kbd> search, <kbd>n</kbd> new item, <kbd>Esc</kbd> close.</p>
      <button className="btn danger" onClick={lock}><LogOut size={16} />Log out &amp; lock</button></div>
  </>);
}
