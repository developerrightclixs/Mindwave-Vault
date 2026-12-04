import { getRecord, isAuthed, json } from "@/lib/server";
export const dynamic = "force-dynamic";
export async function GET() {
  const rec = await getRecord();
  return json({ exists: !!rec, authed: await isAuthed(rec) });
}
