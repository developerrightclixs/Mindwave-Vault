import { getRecord, json } from "@/lib/server";
export const dynamic = "force-dynamic";
export async function GET() {
  const rec = await getRecord();
  if (!rec) return json({ error: "No vault" }, 404);
  return json({ salt: rec.salt, iterations: rec.iterations });
}
