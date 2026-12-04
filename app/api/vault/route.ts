import { getRecord, guard, isAuthed, isB64, json, MAX_VAULT, putRecord } from "@/lib/server";
export const dynamic = "force-dynamic";
export async function GET() {
  const rec = await getRecord();
  if (!rec || !(await isAuthed(rec))) return json({ error: "Unauthorized" }, 401);
  return json({ vault: rec.vault, version: rec.version });
}
export async function PUT(req: Request) {
  const bad = guard(req); if (bad) return bad;
  const rec = await getRecord();
  if (!rec || !(await isAuthed(rec))) return json({ error: "Unauthorized" }, 401);
  const b = await req.json().catch(() => null);
  if (!b || !isB64(b.vault, MAX_VAULT)) return json({ error: "Invalid" }, 400);
  if (b.version !== rec.version) return json({ error: "Vault changed elsewhere. Reload." }, 409);
  const next = { ...rec, vault: b.vault, version: rec.version + 1 };
  await putRecord(next);
  return json({ ok: true, version: next.version });
}
