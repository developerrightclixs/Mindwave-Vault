"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Lock, Eye, EyeOff } from "lucide-react";
import { ITERATIONS, decryptJSON, deriveKeys, encryptJSON, newSalt, strength } from "@/lib/crypto";
import { api } from "@/lib/api";
import type { Item } from "@/lib/types";
import { Logo, Meter } from "./ui";
import Dashboard from "./Dashboard";

type Phase = "loading" | "setup" | "login" | "vault";

export default function App() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [items, setItems] = useState<Item[]>([]);
  const key = useRef<CryptoKey | null>(null);
  const version = useRef(0);
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const [toast, setToast] = useState("");
  const flash = useCallback((m: string) => { setToast(m); setTimeout(() => setToast(""), 2400); }, []);

  useEffect(() => {
    api("/api/auth/status").then((s) => setPhase(s.exists ? "login" : "setup")).catch(() => setPhase("login"));
  }, []);

  const lock = useCallback(async () => {
    key.current = null; setItems([]); setPhase("login");
    await api("/api/auth/logout", "POST", {}).catch(() => {});
  }, []);

  useEffect(() => {
    if (phase !== "vault") return;
    let t = setTimeout(lock, 5 * 60_000);
    const reset = () => { clearTimeout(t); t = setTimeout(lock, 5 * 60_000); };
    const ev = ["mousemove", "keydown", "click", "touchstart"];
    ev.forEach((e) => addEventListener(e, reset));
    return () => { clearTimeout(t); ev.forEach((e) => removeEventListener(e, reset)); };
  }, [phase, lock]);

  /** Optimistic: UI updates instantly, encrypted write is queued in order in the background. */
  const persist = useCallback((next: Item[]) => {
    let prev: Item[] = [];
    setItems((p) => { prev = p; return next; });
    const job = chain.current.then(async () => {
      if (!key.current) throw new Error("Locked");
      const vault = await encryptJSON(key.current, { items: next });
      const r = await api("/api/vault", "PUT", { vault, version: version.current });
      version.current = r.version;
    }).catch((e) => { setItems(prev); if (e.status === 401) lock(); throw e; });
    chain.current = job.catch(() => {});
    return job;
  }, [lock]);

  async function setup(pw: string) {
    const s = newSalt();
    const { key: k, authToken } = await deriveKeys(pw, s);
    const vault = await encryptJSON(k, { items: [] });
    const r = await api("/api/auth/setup", "POST", { salt: s, iterations: ITERATIONS, authToken, vault });
    key.current = k; version.current = r.version; setItems([]); setPhase("vault");
  }

  async function login(pw: string) {
    const p = await api("/api/auth/params");
    const { key: k, authToken } = await deriveKeys(pw, p.salt, p.iterations);
    await api("/api/auth/login", "POST", { authToken });
    const v = await api("/api/vault");
    const data = await decryptJSON<{ items: Item[] }>(k, v.vault);
    key.current = k; version.current = v.version;
    setItems(data.items.map((i) => ({ ...i, type: i.type || "website" }))); setPhase("vault");
  }

  async function changePw(oldPw: string, newPw: string) {
    await chain.current;
    const p = await api("/api/auth/params");
    const old = await deriveKeys(oldPw, p.salt, p.iterations);
    const s = newSalt();
    const nu = await deriveKeys(newPw, s);
    const vault = await encryptJSON(nu.key, { items });
    const r = await api("/api/auth/change", "POST", { oldAuthToken: old.authToken, salt: s, authToken: nu.authToken, vault });
    key.current = nu.key; version.current = r.version;
  }

  if (phase === "loading") return <div className="welcome"><div className="wcard"><Logo size={56} /></div></div>;
  if (phase === "setup" || phase === "login") return <Welcome mode={phase} onSetup={setup} onLogin={login} />;
  return <Dashboard items={items} persist={persist} lock={lock} changePw={changePw} flash={flash} toast={toast} />;
}

function Welcome({ mode, onSetup, onLogin }: { mode: "setup" | "login"; onSetup: (p: string) => Promise<void>; onLogin: (p: string) => Promise<void> }) {
  const [pw, setPw] = useState(""); const [pw2, setPw2] = useState("");
  const [show, setShow] = useState(false); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const setupMode = mode === "setup";

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    if (setupMode) {
      if (pw.length < 12) return setErr("Use at least 12 characters.");
      if (strength(pw).score < 3) return setErr("Password is too weak. Mix letters, numbers, symbols or use a long passphrase.");
      if (pw !== pw2) return setErr("Passwords do not match.");
    }
    setBusy(true);
    try { await (setupMode ? onSetup(pw) : onLogin(pw)); }
    catch (e: any) {
      setErr(e.name === "OperationError" ? "Incorrect master password" : e.message || "Something went wrong");
      setBusy(false);
    }
  }

  return (
    <div className="welcome">
      <form className="wcard" onSubmit={submit}>
        <div className="brand"><Logo size={52} /><div><b>LOCKZEN</b><small>PASSWORD MANAGER</small></div></div>
        <h1>Transparent &amp;<br />Secured.</h1>
        <p className="sub">{setupMode ? "Create the master password for your team vault." : "Only you can see your personal data."}</p>
        {err && <div className="err">{err}</div>}
        <div className="field"><label>Master password</label>
          <div className="inp"><Lock size={16} />
            <input type={show ? "text" : "password"} autoFocus autoComplete={setupMode ? "new-password" : "current-password"} value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Master password" />
            <button type="button" onClick={() => setShow(!show)} aria-label="Toggle visibility">{show ? <EyeOff size={16} /> : <Eye size={16} />}</button></div>
          {setupMode && <Meter pw={pw} />}</div>
        {setupMode && <div className="field"><label>Confirm master password</label>
          <div className="inp"><Lock size={16} /><input type={show ? "text" : "password"} autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} placeholder="Repeat password" /></div></div>}
        <button className="btn blue block" disabled={busy || !pw}>{busy ? "Working…" : setupMode ? "Create Vault" : "Unlock Vault"}</button>
        <p className="fine">{setupMode
          ? "Your master password never leaves this device and cannot be recovered. If you lose it, the vault cannot be opened."
          : "Data is encrypted in your browser with AES-256 before it is stored."}</p>
      </form>
    </div>
  );
}
