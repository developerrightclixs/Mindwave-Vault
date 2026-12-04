import { endSession, guard } from "@/lib/server";
import { NextResponse } from "next/server";
export async function POST(req: Request) {
  const bad = guard(req); if (bad) return bad;
  const res = NextResponse.json({ ok: true });
  endSession(res);
  return res;
}
