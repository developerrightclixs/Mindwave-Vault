import { getRecord, guard, hashToken, isB64, json, MAX_VAULT, putRecord, startSession } from "@/lib/server";
import { NextResponse } from "next/server";
export async function POST(req: Request) {
  const bad = guard(req); if (bad) return bad;
  if (await getRecord()) return json({ error: "Vault already exists" }, 409);
  const b = await req.json().catch(() => null);
  if (!b || !isB64(b.salt, 64) || !isB64(b.authToken, 100) || !isB64(b.vault, MAX_VAULT)) return json({ error: "Invalid" }, 400);
  const iterations = Number(b.iterations);
  if (!Number.isInteger(iterations) || iterations < 300_000 || iterations > 5_000_000) return json({ error: "Invalid" }, 400);
  const rec = { salt: b.salt, iterations, authHash: hashToken(b.authToken), vault: b.vault, version: 1, createdAt: Date.now() };
  if (!(await putRecord(rec, true))) return json({ error: "Vault already exists" }, 409);
  const res = NextResponse.json({ ok: true, version: 1 });
  await startSession(res, rec.authHash);
  return res;
}
