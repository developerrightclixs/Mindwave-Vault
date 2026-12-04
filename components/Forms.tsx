"use client";
import { useMemo, useState } from "react";
import { ArrowLeft, Copy, ExternalLink, Eye, EyeOff, Folder, Globe, Pencil, RefreshCw, Server, Share2, Star, Trash2 } from "lucide-react";
import { randomPassword } from "@/lib/crypto";
import { KINDS, STATUSES, type Item, type ItemType } from "@/lib/types";
import { Avatar, Meter, copy, fmt, fmtDay, hostOf, label, safeHref, useEsc } from "./ui";

/* ---------- reusable secret row ---------- */
function Secret({ title, value, flash }: { title: string; value: string; flash: (m: string) => void }) {
  const [show, setShow] = useState(false);
  return (
    <div className="row"><div><small>{title}</small><div className="v mono">{show ? value : "•".repeat(Math.min(value.length || 8, 14))}</div></div>
      <button onClick={() => setShow(!show)} aria-label="Reveal">{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
      <button onClick={() => copy(value, flash, title)} aria-label={"Copy " + title}><Copy size={16} /></button></div>
  );
}
function Plain({ title, value, flash, href }: { title: string; value: string; flash: (m: string) => void; href?: string }) {
  return (
    <div className="row"><div><small>{title}</small>
      <div className="v">{href ? <a href={href} target="_blank" rel="noopener noreferrer">{value}</a> : value || "—"}</div></div>
      {value && <button onClick={() => copy(value, flash, title)} aria-label={"Copy " + title}><Copy size={16} /></button>}
      {href && <a className="ib" href={href} target="_blank" rel="noopener noreferrer" aria-label="Open"><ExternalLink size={16} /></a>}</div>
  );
}

/* ---------- details ---------- */
export function Details({ it, items, onClose, onEdit, onDelete, onFav, onOpen, flash }: {
  it: Item; items: Item[]; onClose: () => void; onEdit: () => void; onDelete: () => void; onFav: () => void;
  onOpen: (id: string) => void; flash: (m: string) => void;
}) {
  useEsc(onClose);
  const host = it.hostingId ? items.find((x) => x.id === it.hostingId) : undefined;
  const linked = useMemo(() => (it.type === "account" ? items.filter((x) => x.hostingId === it.id) : []), [items, it]);
  const href = safeHref(it.url);
  return (
    <div className="ov" onMouseDown={(e) => e.target === e.currentTarget && onClose()}><div className="modal wide">
      <div className="mh"><button onClick={onClose} aria-label="Close"><ArrowLeft size={18} /></button><h3>{it.type === "website" ? "Website" : it.kind || "Account"}</h3>
        <button className={"star" + (it.favorite ? " on" : "")} onClick={onFav} aria-label="Favorite"><Star size={18} fill={it.favorite ? "#f5b301" : "none"} /></button></div>
      <div className="hero"><div><b>{it.type === "website" ? it.url.replace(/^https?:\/\//, "").replace(/\/$/, "") || label(it) : label(it)}</b>
        <span className="muted">{it.type === "website" ? "Website" : it.kind}</span></div></div>

      {it.type === "website" && href && <Plain title="Website" value={it.url} href={href} flash={flash} />}
      <Plain title="Username / Email" value={it.username} flash={flash} />
      {it.password && <Secret title="Password" value={it.password} flash={flash} />}
      {it.type === "account" && it.url && <Plain title="Login URL" value={it.url} href={href} flash={flash} />}

      {it.type === "website" && (it.status || it.changedAt || it.expiresAt) && (
        <div className="row"><div><small>Status</small><div className="v">{it.status || "—"}</div></div>
          <div><small>Password changed</small><div className="v">{fmtDay(it.changedAt)}</div></div>
          <div><small>Expires</small><div className="v">{fmtDay(it.expiresAt)}</div></div></div>)}

      {it.type === "website" && (
        host ? (<>
          <div className="sub-h"><Server size={14} /> Hosting account <button className="link" onClick={() => onOpen(host.id)}>Open</button></div>
          <Plain title={host.title} value={host.username} flash={flash} />
          {host.password && <Secret title="Hosting password" value={host.password} flash={flash} />}
        </>) : <div className="muted small">No hosting account linked.</div>
      )}

      {linked.length > 0 && (<>
        <div className="sub-h"><Globe size={14} /> Websites on this account ({linked.length})</div>
        <div className="mini">{linked.map((w) => <button key={w.id} onClick={() => onOpen(w.id)}>{hostOf(w.url || w.title)}</button>)}</div></>)}

      {it.notes && <div className="row"><div><small>Notes</small><div className="v" style={{ whiteSpace: "pre-wrap" }}>{it.notes}</div></div></div>}
      <div className="acts">
        <button className="btn ghost" onClick={onEdit}><Pencil size={16} />Edit</button>
        <button className="btn ghost" onClick={() => copy(`${it.url}\n${it.username}\n${it.password}`, flash, "Login")}><Share2 size={16} />Copy all</button>
        <button className="btn danger" onClick={onDelete}><Trash2 size={16} />Delete</button>
      </div>
      <div className="meta">Modified {fmt(it.updatedAt)} · Created {fmt(it.createdAt)}</div>
    </div></div>
  );
}

/* ---------- editor ---------- */
export function Editor({ it, type: initType, kind: initKind, accounts, onClose, onSave }: {
  it: Item | null; type: ItemType; kind?: string; accounts: Item[]; onClose: () => void; onSave: (i: Item) => void;
}) {
  useEsc(onClose);
  const [type, setType] = useState<ItemType>(it?.type ?? initType);
  const [f, setF] = useState({
    title: it?.title ?? "", username: it?.username ?? "", password: it?.password ?? "", url: it?.url ?? "", notes: it?.notes ?? "",
    status: it?.status ?? "Password Changed", changedAt: it?.changedAt ?? "", expiresAt: it?.expiresAt ?? "",
    hostingId: it?.hostingId ?? "", kind: it?.kind ?? initKind ?? "Hosting",
  });
  const [show, setShow] = useState(false); const [len, setLen] = useState(20); const [sym, setSym] = useState(true);
  const [err, setErr] = useState("");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<any>) => setF({ ...f, [k]: e.target.value });
  const web = type === "website";

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (web && !safeHref(f.url)) return setErr("Enter a valid website address, e.g. example.com");
    if (!web && !f.title.trim()) return setErr("Name is required, e.g. Hostinger");
    if (f.url && !safeHref(f.url)) return setErr("URL must be a valid http(s) link.");
    const now = Date.now();
    onSave({
      id: it?.id ?? crypto.randomUUID(), type, favorite: it?.favorite ?? false, createdAt: it?.createdAt ?? now, updatedAt: now,
      title: f.title.trim() || (web ? hostOf(f.url) : ""), username: f.username.trim(), password: f.password,
      url: f.url ? safeHref(f.url) : "", notes: f.notes,
      ...(web ? { status: f.status, changedAt: f.changedAt, expiresAt: f.expiresAt, hostingId: f.hostingId } : { kind: f.kind }),
    });
  }

  return (
    <div className="ov"><form className="modal wide" onSubmit={submit}>
      <div className="mh"><button type="button" onClick={onClose} aria-label="Close"><ArrowLeft size={18} /></button><h3>{it ? "Edit" : "Add"} {web ? "website" : "account"}</h3><span style={{ width: 32 }} /></div>
      {!it && <div className="seg"><button type="button" className={web ? "on" : ""} onClick={() => setType("website")}><Globe size={14} /> Website</button>
        <button type="button" className={!web ? "on" : ""} onClick={() => setType("account")}><Server size={14} /> Account</button></div>}
      {err && <div className="err">{err}</div>}

      {web ? (
        <div className="field"><label>Website URL</label><div className="inp"><input autoFocus placeholder="example.com" value={f.url} onChange={set("url")} maxLength={300} /></div></div>
      ) : (<div className="g2">
        <div className="field"><label>Name</label><div className="inp"><input autoFocus placeholder="e.g. Hostinger, Trello" value={f.title} onChange={set("title")} maxLength={100} /></div></div>
        <div className="field"><label>Type</label><div className="inp"><select value={f.kind} onChange={set("kind")}>{KINDS.map((k) => <option key={k}>{k}</option>)}</select></div></div></div>)}

      <div className="field"><label>{web ? "Site login / username" : "Email / username"}</label><div className="inp"><input autoComplete="off" value={f.username} onChange={set("username")} maxLength={200} /></div></div>
      <div className="field"><label>Password</label>
        <div className="inp"><input type={show ? "text" : "password"} autoComplete="new-password" value={f.password} onChange={set("password")} maxLength={500} />
          <button type="button" onClick={() => setShow(!show)} aria-label="Show">{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
          <button type="button" onClick={() => { setF({ ...f, password: randomPassword(len, { lower: true, upper: true, digits: true, symbols: sym }) }); setShow(true); }} aria-label="Generate"><RefreshCw size={16} /></button></div>
        <Meter pw={f.password} /></div>
      <div className="gen"><span>Generator</span><label>Length <input type="range" min={12} max={48} value={len} onChange={(e) => setLen(+e.target.value)} /> {len}</label>
        <label><input type="checkbox" checked={sym} onChange={(e) => setSym(e.target.checked)} /> Symbols</label></div>

      {web && (<>
        <div className="g2">
          <div className="field"><label>Status</label><div className="inp"><input list="sts" value={f.status} onChange={set("status")} /><datalist id="sts">{STATUSES.map((s) => <option key={s} value={s} />)}</datalist></div></div>
          <div className="field"><label>Hosting account</label><div className="inp"><select value={f.hostingId} onChange={set("hostingId")}>
            <option value="">— none —</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.title} · {a.username}</option>)}</select></div></div>
          <div className="field"><label>Password changed on</label><div className="inp"><input type="date" value={f.changedAt} onChange={set("changedAt")} /></div></div>
          <div className="field"><label>Hosting expires</label><div className="inp"><input type="date" value={f.expiresAt} onChange={set("expiresAt")} /></div></div>
        </div></>)}
      {!web && <div className="field"><label>Login URL <span>(optional)</span></label><div className="inp"><input placeholder="https://hpanel.hostinger.com" value={f.url} onChange={set("url")} maxLength={300} /></div></div>}
      <div className="field"><label>Notes <span>(optional)</span></label><textarea className="inp" value={f.notes} onChange={set("notes")} maxLength={2000} /></div>
      <div className="two"><button type="button" className="btn ghost" onClick={onClose}>Cancel</button><button className="btn">Save</button></div>
    </form></div>
  );
}
