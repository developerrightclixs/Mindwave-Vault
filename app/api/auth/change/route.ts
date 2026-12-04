import { getRecord, guard, hashToken, isAuthed, isB64, json, MAX_VAULT, putRecord, rateLimit, safeEq, startSession } from "@/lib/server";
import { NextResponse } from "next/server";
export async function POST(req: Request) {
  const bad = guard(req); if (bad) return bad;
  const rec = await getRecord();
  if (!rec || !(await isAuthed(rec))) return json({ error: "Unauthorized" }, 401);
  if (!(await rateLimit(req))) return json({ error: "Too many attempts" }, 429);
  const b = await req.json().catch(() => null);
  if (!b || !isB64(b.oldAuthToken, 100) || !isB64(b.salt, 64) || !isB64(b.authToken, 100) || !isB64(b.vault, MAX_VAULT))
    return json({ error: "Invalid" }, 400);
  if (!safeEq(hashToken(b.oldAuthToken), rec.authHash)) return json({ error: "Current password is incorrect" }, 403);
  const next = { ...rec, salt: b.salt, authHash: hashToken(b.authToken), vault: b.vault, version: rec.version + 1 };
  await putRecord(next);
  const res = NextResponse.json({ ok: true, version: next.version });
  await startSession(res, next.authHash);
  return res;
}
