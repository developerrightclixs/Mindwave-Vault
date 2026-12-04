import { getRecord, guard, hashToken, isB64, json, rateLimit, safeEq, startSession } from "@/lib/server";
import { NextResponse } from "next/server";
export async function POST(req: Request) {
  const bad = guard(req); if (bad) return bad;
  if (!(await rateLimit(req))) return json({ error: "Too many attempts. Try again in 15 minutes." }, 429);
  const rec = await getRecord();
  const b = await req.json().catch(() => null);
  if (!rec || !b || !isB64(b.authToken, 100) || !safeEq(hashToken(b.authToken), rec.authHash))
    return json({ error: "Incorrect master password" }, 401);
  const res = NextResponse.json({ ok: true });
  await startSession(res, rec.authHash);
  return res;
}
