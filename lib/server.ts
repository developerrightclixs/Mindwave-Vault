import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { Redis } from "@upstash/redis";

export type VaultRecord = {
  salt: string; iterations: number; authHash: string; vault: string; version: number; createdAt: number;
};

const KEY = "lockzen:vault";
const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const redis = url && token ? new Redis({ url, token }) : null;
const FILE = path.join(process.cwd(), ".data", "vault.json");
const isProd = process.env.NODE_ENV === "production";

function secret() {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 32) return s;
  if (isProd) throw new Error("SESSION_SECRET (>=32 chars) is required in production");
  return "dev-only-secret-dev-only-secret-dev-only";
}

export async function getRecord(): Promise<VaultRecord | null> {
  if (redis) return (await redis.get<VaultRecord>(KEY)) ?? null;
  if (isProd) throw new Error("Redis storage is not configured");
  try { return JSON.parse(await fs.readFile(FILE, "utf8")); } catch { return null; }
}

/** Atomic-ish write. `create` only succeeds if nothing exists yet. */
export async function putRecord(r: VaultRecord, create = false): Promise<boolean> {
  if (redis) {
    if (create) return (await redis.set(KEY, r, { nx: true })) === "OK";
    await redis.set(KEY, r); return true;
  }
  if (create && (await getRecord())) return false;
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, JSON.stringify(r));
  return true;
}

export const hashToken = (t: string) => createHash("sha256").update("lockzen:" + t).digest("hex");
export const safeEq = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

// ---- session cookie: exp.nonce.hmac(exp.nonce.authHash) -> invalidated when master password changes
const COOKIE = "lz_session";
const TTL = 60 * 60 * 8;
const sign = (payload: string, authHash: string) =>
  createHmac("sha256", secret()).update(payload + "." + authHash).digest("base64url");

export async function startSession(res: NextResponse, authHash: string) {
  const payload = `${Math.floor(Date.now() / 1000) + TTL}.${randomBytes(8).toString("base64url")}`;
  res.cookies.set(COOKIE, `${payload}.${sign(payload, authHash)}`, {
    httpOnly: true, secure: isProd, sameSite: "strict", path: "/", maxAge: TTL,
  });
}
export const endSession = (res: NextResponse) => res.cookies.set(COOKIE, "", { path: "/", maxAge: 0 });

export async function isAuthed(rec: VaultRecord | null) {
  if (!rec) return false;
  const v = (await cookies()).get(COOKIE)?.value;
  if (!v) return false;
  const i = v.lastIndexOf(".");
  const payload = v.slice(0, i), mac = v.slice(i + 1);
  const exp = Number(payload.split(".")[0]);
  return exp > Date.now() / 1000 && safeEq(mac, sign(payload, rec.authHash));
}

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status });

/** Reject cross-origin / non-JSON writes (CSRF defence in depth on top of SameSite=Strict). */
export function guard(req: Request): NextResponse | null {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (origin && host && new URL(origin).host !== host) return json({ error: "Bad origin" }, 403);
  if (!req.headers.get("content-type")?.includes("application/json")) return json({ error: "Bad request" }, 415);
  return null;
}

// ---- login rate limit (per IP, 8 attempts / 15 min)
const mem = new Map<string, { n: number; t: number }>();
export async function rateLimit(req: Request): Promise<boolean> {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  const WINDOW = 900, MAX = 8;
  if (redis) {
    const k = `lockzen:rl:${ip}`;
    const n = await redis.incr(k);
    if (n === 1) await redis.expire(k, WINDOW);
    return n <= MAX;
  }
  const now = Date.now(), e = mem.get(ip);
  if (!e || now - e.t > WINDOW * 1000) { mem.set(ip, { n: 1, t: now }); return true; }
  return ++e.n <= MAX;
}

export const MAX_VAULT = 1_000_000; // ~1MB ciphertext cap
export const isB64 = (s: unknown, max = 200): s is string =>
  typeof s === "string" && s.length > 0 && s.length <= max && /^[A-Za-z0-9+/=]+$/.test(s);
